// glue between TcoLib (compiled to WebAssembly) and the emulator page.
// Hal calls go to JS imports ("emu" module), JS calls the emu_* exports

#include <cstdarg>
#include <cstdio>
#include <cstring>
#include <string>
#include <vector>

#include "tco/tco.hpp"

#define EMU_IMPORT(name)                                                       \
    extern "C" __attribute__((import_module("emu"), import_name(#name)))
#define EMU_EXPORT(name) extern "C" __attribute__((export_name(#name)))

EMU_IMPORT(set_tile_lights) void js_set_tile_lights(int tile_ID, int state);
EMU_IMPORT(move_switch) void js_move_switch(int port, int order);
EMU_IMPORT(set_power_level) void js_set_power_level(int port, int level);
EMU_IMPORT(save_config) int js_save_config(const char *json, int len);
EMU_IMPORT(send) void js_send(int client, const char *text, int len);
EMU_IMPORT(log) void js_log(int level, const char *message, int len);

class EmuHal : public Tco::Hal
{
public:
    void set_tile_lights(uint8_t tile_ID, uint16_t state) override
    {
        js_set_tile_lights(tile_ID, state);
    }

    void move_switch(uint8_t port, OrderType order) override
    {
        js_move_switch(port, (int)order);
    }

    void set_power_level(uint8_t port, int16_t level) override
    {
        js_set_power_level(port, level);
    }

    bool save_config(const char *json, size_t len) override
    {
        return js_save_config(json, (int)len) != 0;
    }

    void send(int client, const char *text, size_t len) override
    {
        js_send(client, text, (int)len);
    }

    void log(Tco::LogLevel level, const char *message) override
    {
        js_log((int)level, message, (int)strlen(message));
    }
};

// one emulated Controller per page
static EmuHal hal;
static Tco::Controller *controller = nullptr;

static std::vector<char> text_buffer;
static std::vector<uint32_t> words_buffer;
static std::string state;

/* ---------------------------------------------------------- buffers */

// JS writes its text / tile words here before calling
EMU_EXPORT(emu_text_buffer) char *emu_text_buffer(int size)
{
    text_buffer.resize(size + 1);
    return text_buffer.data();
}

EMU_EXPORT(emu_words_buffer) uint32_t *emu_words_buffer(int count)
{
    words_buffer.resize(count > 0 ? count : 1);
    return words_buffer.data();
}

/* ---------------------------------------------------------- lifecycle */

EMU_EXPORT(emu_reset) void emu_reset()
{
    delete controller;
    controller = new Tco::Controller(hal);
}

// text_buffer: stored config, words_buffer: default board
EMU_EXPORT(emu_begin)
void emu_begin(uint32_t now_ms, int config_len, int default_count)
{
    controller->begin(now_ms, text_buffer.data(), config_len,
                      words_buffer.data(), default_count);
}

EMU_EXPORT(emu_tick) void emu_tick(uint32_t now_ms)
{
    controller->tick(now_ms);
}

/* ---------------------------------------------------------- hardware */

EMU_EXPORT(emu_on_board) void emu_on_board(int count)
{
    controller->on_board(words_buffer.data(), count);
}

EMU_EXPORT(emu_on_panel_button)
void emu_on_panel_button(int tile_ID, int corner, int pressed)
{
    controller->on_panel_button(tile_ID, (Tco::Tile::Corner)corner,
                                pressed != 0);
}

EMU_EXPORT(emu_on_switch_status) void emu_on_switch_status(int port, int info)
{
    controller->on_switch_status(port, (InfoType)info);
}

EMU_EXPORT(emu_on_zone_occupied)
void emu_on_zone_occupied(int port, int occupied)
{
    controller->on_zone_occupied(port, occupied != 0);
}

EMU_EXPORT(emu_on_sensor) void emu_on_sensor(int port, int sensor, int train)
{
    controller->on_sensor(port, sensor, train != 0);
}

EMU_EXPORT(emu_on_device_status)
void emu_on_device_status(int port, int type, int online)
{
    controller->on_device_status(port, (DeviceType)type, online != 0);
}

/* ---------------------------------------------------------- web */

EMU_EXPORT(emu_client_connected) void emu_client_connected(int client)
{
    controller->client_connected(client);
}

// text in text_buffer
EMU_EXPORT(emu_client_message) void emu_client_message(int client, int len)
{
    controller->client_message(client, text_buffer.data(), len);
}

EMU_EXPORT(emu_client_disconnected) void emu_client_disconnected(int client)
{
    controller->client_disconnected(client);
}

/* ---------------------------------------------------------- geometry */
// the library's own track rules, used to move the trains

EMU_EXPORT(emu_tile_exit) int emu_tile_exit(uint32_t word, int entry, int pos)
{
    return (int)Tco::Tile(word).get_exit((Tco::Side)entry,
                                         (Tco::Switch::Position)pos);
}

EMU_EXPORT(emu_tile_sides) int emu_tile_sides(uint32_t word)
{
    return Tco::Tile(word).get_track_sides();
}

/* ---------------------------------------------------------- state */

static void add(std::string &s, const char *format, ...)
    __attribute__((format(printf, 2, 3)));

static void add(std::string &s, const char *format, ...)
{
    char b[160];
    va_list args;
    va_start(args, format);
    vsnprintf(b, sizeof(b), format, args);
    va_end(args);
    s += b;
}

// what the library sees, as JSON, for the emulator panels
EMU_EXPORT(emu_state) const char *emu_state()
{
    const Tco::Board &board = controller->get_board();
    state = "{";

    add(state, "\"source\":%d,\"tiles\":[", (int)board.get_source());
    bool first = true;
    for (const Tco::Tile &t : board.get_tiles())
    {
        add(state, "%s{\"w\":%lu,\"l\":%u,\"sw\":%d,\"z\":%d,\"det\":[",
            first ? "" : ",", (unsigned long)t.get_as_compressed(),
            (unsigned)t.get_lights_state(), t.get_switch_port(),
            t.get_zone());
        bool first_det = true;
        for (const Tco::Detector &d : t.get_detectors())
        {
            add(state, "%s[%d,%d,%d,%d,%d,%d]", first_det ? "" : ",", d.zone,
                d.a, d.b, d.a_active, d.b_active, d.direction);
            first_det = false;
        }
        state += "]}";
        first = false;
    }

    state += "],\"switches\":[";
    first = true;
    for (const Tco::Switch &s : controller->get_switches())
    {
        add(state, "%s[%d,%d,%d,%d]", first ? "" : ",", s.get_port(),
            (int)s.get_position(), s.is_online(), s.is_locked());
        first = false;
    }

    state += "],\"powers\":[";
    first = true;
    for (const Tco::Power &p : controller->get_powers())
    {
        add(state, "%s[%d,%d,%d,%d]", first ? "" : ",", p.get_port(),
            p.get_level(), p.is_occupied(), p.is_online());
        first = false;
    }

    state += "],\"zones\":[";
    first = true;
    for (const Tco::Zone &z : board.get_zones())
    {
        add(state, "%s{\"power\":%d,\"occupied\":%d,\"tiles\":[",
            first ? "" : ",", z.power, z.occupied);
        for (size_t i = 0; i < z.tiles.size(); i++)
        {
            add(state, "%s%d", i ? "," : "", z.tiles[i]);
        }
        state += "]}";
        first = false;
    }

    state += "],\"routes\":[";
    first = true;
    for (const Tco::Route &r : controller->get_routes())
    {
        add(state, "%s{\"from\":%d,\"to\":%d,\"state\":%d,\"tiles\":[",
            first ? "" : ",", r.get_from_tile(), r.get_to_tile(),
            (int)r.get_state());
        for (size_t i = 0; i < r.get_steps().size(); i++)
        {
            add(state, "%s%d", i ? "," : "", r.get_steps()[i].tile_ID);
        }
        state += "]}";
        first = false;
    }

    state += "],\"warnings\":[";
    first = true;
    for (const Tco::Warning &w : board.get_warnings())
    {
        add(state, "%s[%d,%d,%d]", first ? "" : ",", (int)w.type, w.tile_ID,
            w.detail);
        first = false;
    }

    state += "],\"config\":";
    const std::string config = board.get_config();
    state += config.empty() ? "null" : config;
    state += "}";
    return state.c_str();
}
