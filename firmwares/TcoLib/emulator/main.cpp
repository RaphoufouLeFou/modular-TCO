#include "../tests/private.hpp"
#include "emu.hpp"
#include "json.hpp"

#define TILE_COUNT 255

static std::vector<Tile> tiles;
static uint16_t lights[TILE_COUNT + 1];
static Json config;

struct StopPath
{
    Signal *signal;
    const Json *path;
    int id;
};
static std::vector<StopPath> stops;

static void read_config()
{
    std::vector<char> text(Emu::get_config(nullptr, 0) + 1);
    Emu::get_config(text.data(), text.size());
    config = Json::parse(text.data());
}

static void add_tiles()
{
    uint32_t words[TILE_COUNT];
    size_t count = Emu::get_board(words, TILE_COUNT);
    count = count < TILE_COUNT ? count : TILE_COUNT;
    tiles.assign(words, words + count);
    for (Tile &t : tiles)
    {
        if (t.get_pos().is_on_board())
        {
            Board::tiles_[t.get_pos().x_][t.get_pos().y_] = &t;
        }
        t.set_zone(Emu::get_power_port(t.get_id()));
        lights[t.get_id()] = 0xFFFF;
    }
}

static void add_detectors()
{
    for (const Json &t : config.get("tiles").get_items())
    {
        for (const Json &d : t.get("det").get_items())
        {
            for (int i = 1; i <= 2; i++)
            {
                if (d[i].get_int() >= 0)
                {
                    Logic::detectors_.emplace_back(
                        Emu::detector_ID(d[0].get_int(), d[i].get_int()),
                        t.get("z").get_int(UINT8_ERROR));
                }
            }
        }
    }
    for (const Json &d : config.get("detectors").get_items())
    {
        const int id = d[0].get_int();
        if (id >= 0 && !Logic::detector_from_id(id))
        {
            Logic::detectors_.emplace_back(id, UINT8_ERROR);
        }
    }
}

static void add_powers()
{
    for (uint8_t port = 0; port < MAX_ZONES; port++)
    {
        if (Emu::get_device(port) == DeviceType::POWER)
        {
            Logic::powers_.emplace_back(port);
            Logic::powers_.back().level_ = 0;
            Emu::set_power_level(port, 0);
        }
    }
}

static void add_switches()
{
    for (Tile &t : tiles)
    {
        const uint8_t port = Emu::get_switch_port(t.get_id());
        if (port != UINT8_ERROR)
        {
            Logic::switches_.emplace_back(port);
            Logic::switches_.back().set_tile(&t);
            t.set_switch(&Logic::switches_.back());
        }
    }
}

static void add_signals()
{
    for (Tile &t : tiles)
    {
        const uint8_t port = Emu::get_signal_port(t.get_id());
        if (port == UINT8_ERROR)
        {
            continue;
        }
        Logic::signals_.emplace_back(
            Emu::signal_ID(port, Emu::get_signal_number(t.get_id())));
        Signal &s = Logic::signals_.back();
        s.set_tile(&t);
        s.set_status(Signal::status::RED);
        s.set_stop_det_id(UINT8_ERROR);
        t.set_signal(&s);

        for (const Json &p : config.get("paths").get_items())
        {
            if (p.get("id").get_int() == s.get_id())
            {
                set_direction(s, p.get("dir").get_int(1));
                stops.push_back({ &s, &p.get("stop"), -1 });
            }
        }
    }
}

void setup()
{
    read_config();
    add_tiles();

    Logic::Init(tiles.size(), tiles.size(),
                tiles.size() * 4 + config.get("detectors").get_items().size(),
                MAX_ZONES);
    add_detectors();
    add_powers();
    add_switches();
    add_signals();

    Emu::log("TcoLib: %u tiles, %u signals, %u switches, %u powers, "
             "%u detectors", (unsigned)tiles.size(),
             (unsigned)Logic::signals_.size(),
             (unsigned)Logic::switches_.size(),
             (unsigned)Logic::powers_.size(),
             (unsigned)Logic::detectors_.size());
}

static void read_zones()
{
    for (uint8_t zone = 0; zone < MAX_ZONES; zone++)
    {
        Board::set_zone_occupied_status(zone, Emu::is_occupied(zone));
    }
}

static void read_detectors()
{
    for (Detector &d : Logic::detectors_)
    {
        d.set_triggered(d.is_there_a_train());
    }
}

static void update_stops()
{
    for (StopPath &s : stops)
    {
        const Json *path = s.path;
        while (path->is_list())
        {
            const InfoType position =
                Emu::get_switch((*path)[0].get_int());
            if (position != InfoType::PLUS && position != InfoType::MINUS)
            {
                break;
            }
            path = &(*path)[position == InfoType::MINUS ? 2 : 1];
        }
        if (!path->is_list() && path->get_int() != s.id)
        {
            s.id = path->get_int();
            s.signal->set_stop_det_id(s.id);
        }
    }
}

static uint16_t get_tile_lights(Tile &t)
{
    const uint16_t light = (uint16_t)t.get_light();
    Switch *s = t.get_switch();
    const bool minus = s && s->get_position() == Switch::position::MINUS;
    uint16_t res = minus ? light << 2 : light;
    if (t.get_type() == Tile::Type::Crossing)
    {
        res = light | light << 2;
    }
    if (Signal *signal = t.get_signal())
    {
        res |= (signal->get_status() == Signal::status::RED ? 1 : 2) << 4;
    }
    return res;
}

static void send_lights()
{
    for (Tile &t : tiles)
    {
        t.Update();
        const uint16_t state = get_tile_lights(t);
        if (state != lights[t.get_id()])
        {
            lights[t.get_id()] = state;
            Emu::set_tile_lights(t.get_id(), state);
        }
    }
}

void loop(uint32_t )
{
    read_zones();
    read_detectors();
    update_stops();
    Logic::Update();
    send_lights();
}

void on_button(uint8_t tile_ID, bool pressed)
{
    Logic::ButtonPress(tile_ID, pressed);
}
