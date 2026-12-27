// glue between the C++ code and the page. Nothing to change here
//
// the page gives the "emu" imports (js/core/backend.js) and calls the
// emu_* exports

#include "emu.hpp"

#include <cstdarg>
#include <cstdio>

#define EMU_IMPORT(name)                                                       \
    extern "C" __attribute__((import_module("emu"), import_name(#name)))
#define EMU_EXPORT(name) extern "C" __attribute__((export_name(#name)))

EMU_IMPORT(device) int js_device(int port);
EMU_IMPORT(order) int js_order(int port, int order, uint32_t value);
EMU_IMPORT(fetch) int js_fetch(int port, int fetch, int value);
EMU_IMPORT(tile_lights) void js_tile_lights(int tile_ID, int state);
EMU_IMPORT(board) int js_board(uint32_t *tiles, int max);
EMU_IMPORT(config) int js_config(char *json, int max);
EMU_IMPORT(link) int js_link(int what, int tile_ID, int corner);
EMU_IMPORT(log) void js_log(const char *text, int len);

// values of "what" for js_link()
enum class LinkType : uint8_t
{
    SWITCH_PORT = 0,
    POWER_PORT,
    SIGNAL_PORT,
    SIGNAL_NUMBER,

    // unique IDs
    SIGNAL_ID,
    DETECTOR_ID,
    SIGNAL_ID_PORT,
    SIGNAL_ID_NUMBER,
    DETECTOR_ID_PORT,
    DETECTOR_ID_NUMBER,
};

static uint8_t get_link(LinkType what, uint8_t tile_ID, uint8_t corner = 0)
{
    return js_link((int)what, tile_ID, corner);
}

// last lights sent to each signal, a CHANGE_LIGHT order sets them all
static uint32_t signal_lights[256][3];

namespace Emu
{
    DeviceType get_device(uint8_t port)
    {
        return (DeviceType)js_device(port);
    }

    StatusType order(uint8_t port, OrderType order, uint32_t value)
    {
        const StatusType res =
            (StatusType)js_order(port, (int)order, value);
        const uint8_t signal = value >> 24;
        if (order == OrderType::CHANGE_LIGHT && res == StatusType::OK
            && signal < 3)
        {
            signal_lights[port][signal] = value & 0x00FFFFFF;
        }
        return res;
    }

    InfoType fetch(uint8_t port, FetchType fetch, uint8_t value)
    {
        return (InfoType)js_fetch(port, (int)fetch, value);
    }

    StatusType set_light(uint8_t port, uint8_t signal, Light light, bool on)
    {
        const uint32_t old = get_lights(port, signal);
        return set_lights(port, signal, on ? old | light : old & ~light);
    }

    StatusType set_lights(uint8_t port, uint8_t signal, uint32_t lights)
    {
        return order(port, OrderType::CHANGE_LIGHT,
                     ((uint32_t)signal << 24) | (lights & 0x00FFFFFF));
    }

    uint32_t get_lights(uint8_t port, uint8_t signal)
    {
        return signal < 3 ? signal_lights[port][signal] : 0;
    }

    StatusType move_switch(uint8_t port, OrderType order)
    {
        if (order != OrderType::MOVE_PLUS && order != OrderType::MOVE_MINUS)
        {
            return StatusType::UNKNOWN_COMMAND_ERROR;
        }
        return Emu::order(port, order);
    }

    InfoType get_switch(uint8_t port)
    {
        return fetch(port, FetchType::RAIL_SWITCH_STATUS);
    }

    StatusType set_power_level(uint8_t port, int16_t level)
    {
        return order(port, OrderType::SET_POWER_LEVEL, (uint16_t)level);
    }

    bool is_occupied(uint8_t port)
    {
        return fetch(port, FetchType::POWER_DETECTOR)
            == InfoType::HAVE_TRAIN;
    }

    bool get_detector(uint8_t port, uint8_t number)
    {
        return fetch(port, FetchType::INFARED_DETECTOR, number)
            == InfoType::HAVE_TRAIN;
    }

    uint8_t signal_ID(uint8_t port, uint8_t signal)
    {
        return get_link(LinkType::SIGNAL_ID, port, signal);
    }

    uint8_t detector_ID(uint8_t port, uint8_t number)
    {
        return get_link(LinkType::DETECTOR_ID, port, number);
    }

    uint8_t signal_port(uint8_t ID)
    {
        return get_link(LinkType::SIGNAL_ID_PORT, ID);
    }

    uint8_t signal_number(uint8_t ID)
    {
        return get_link(LinkType::SIGNAL_ID_NUMBER, ID);
    }

    uint8_t detector_port(uint8_t ID)
    {
        return get_link(LinkType::DETECTOR_ID_PORT, ID);
    }

    uint8_t detector_number(uint8_t ID)
    {
        return get_link(LinkType::DETECTOR_ID_NUMBER, ID);
    }

    void set_tile_lights(uint8_t tile_ID, uint16_t state)
    {
        js_tile_lights(tile_ID, state);
    }

    size_t get_board(uint32_t *tiles, size_t max)
    {
        return js_board(tiles, (int)max);
    }

    size_t get_config(char *json, size_t max)
    {
        return js_config(json, (int)max);
    }

    uint8_t get_switch_port(uint8_t tile_ID)
    {
        return get_link(LinkType::SWITCH_PORT, tile_ID);
    }

    uint8_t get_power_port(uint8_t tile_ID)
    {
        return get_link(LinkType::POWER_PORT, tile_ID);
    }

    uint8_t get_signal_port(uint8_t tile_ID, uint8_t corner)
    {
        return get_link(LinkType::SIGNAL_PORT, tile_ID, corner);
    }

    uint8_t get_signal_number(uint8_t tile_ID, uint8_t corner)
    {
        return get_link(LinkType::SIGNAL_NUMBER, tile_ID, corner);
    }

    void log(const char *format, ...)
    {
        char text[256];
        va_list args;
        va_start(args, format);
        int len = vsnprintf(text, sizeof(text), format, args);
        va_end(args);
        if (len >= (int)sizeof(text))
        {
            len = sizeof(text) - 1;
        }
        js_log(text, len);
    }
} // namespace Emu

EMU_EXPORT(emu_setup) void emu_setup()
{
    setup();
}

EMU_EXPORT(emu_loop) void emu_loop(uint32_t now_ms)
{
    loop(now_ms);
}

EMU_EXPORT(emu_button) void emu_button(int tile_ID, int corner, int pressed)
{
    on_button(tile_ID, corner, pressed != 0);
}
