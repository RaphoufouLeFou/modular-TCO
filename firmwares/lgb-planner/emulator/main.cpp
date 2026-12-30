// example, to replace with the bridge to TcoLib
//
// black button: moves its switch
// green button: opens or closes the signal of the same tile
// panel: red on occupied zones, yellow on the switch position
//
// no route and no safety: a red signal does not stop a train

#include "emu.hpp"

// half speed
#define START_LEVEL 16000

// see Emu::set_tile_lights()
#define TILE_RED 1
#define TILE_YELLOW 3
#define ASPECT_RED 1
#define ASPECT_GREEN 2

// see Tile::Type
#define TILE_SWITCH 3
#define TILE_SWITCH_MIRROR 4

// see Tile::get_as_compressed()
#define BUTTON_GREEN 1

static uint32_t tiles[255];
static size_t tile_count = 0;

static bool is_open(uint8_t port, uint8_t signal)
{
    return Emu::get_lights(port, signal) & GREEN;
}

static void set_signal(uint8_t port, uint8_t signal, bool open)
{
    Emu::set_lights(port, signal, open ? GREEN | WHITE : RED);
}

static uint8_t get_button(uint8_t tile_ID)
{
    for (size_t i = 0; i < tile_count; i++)
    {
        if (tiles[i] >> 24 == tile_ID)
        {
            return (tiles[i] >> 16) & 0x03;
        }
    }
    return 0;
}

static uint16_t get_tile_lights(uint32_t tile)
{
    const uint8_t id = tile >> 24;
    const uint8_t type = (tile >> 20) & 0x0F;
    const uint8_t zone = Emu::get_power_port(id);
    const uint8_t base =
        zone != UINT8_ERROR && Emu::is_occupied(zone) ? TILE_RED : 0;

    // l1: straight, l2: diverging
    uint8_t l1 = base;
    uint8_t l2 = base;
    if (type == TILE_SWITCH || type == TILE_SWITCH_MIRROR)
    {
        const InfoType position = Emu::get_switch(Emu::get_switch_port(id));
        l1 = position == InfoType::PLUS ? TILE_YELLOW : l1;
        l2 = position == InfoType::MINUS ? TILE_YELLOW : l2;
    }

    uint16_t res = l1 | l2 << 2;
    const uint8_t port = Emu::get_signal_port(id);
    if (port != UINT8_ERROR)
    {
        const uint8_t signal = Emu::get_signal_number(id);
        res |= (is_open(port, signal) ? ASPECT_GREEN : ASPECT_RED) << 4;
    }
    return res;
}

void setup()
{
    tile_count = Emu::get_board(tiles, 255);

    for (uint8_t port = 0; port < 16; port++)
    {
        switch (Emu::get_device(port))
        {
        case DeviceType::SWITCH:
            for (uint8_t signal = 0; signal < 3; signal++)
            {
                set_signal(port, signal, false);
            }
            break;
        case DeviceType::POWER:
            Emu::set_power_level(port, START_LEVEL);
            break;
        default:
            break;
        }
    }
}

void loop(uint32_t /* now_ms */)
{
    for (size_t i = 0; i < tile_count; i++)
    {
        Emu::set_tile_lights(tiles[i] >> 24, get_tile_lights(tiles[i]));
    }
}

void on_button(uint8_t tile_ID, bool pressed)
{
    if (!pressed)
    {
        return;
    }

    // a green button is on the same tile as its signal
    uint8_t port = Emu::get_signal_port(tile_ID);
    if (get_button(tile_ID) == BUTTON_GREEN && port != UINT8_ERROR)
    {
        const uint8_t signal = Emu::get_signal_number(tile_ID);
        set_signal(port, signal, !is_open(port, signal));
        return;
    }

    port = Emu::get_switch_port(tile_ID);
    if (port == UINT8_ERROR)
    {
        Emu::log("tile %u: button without link", (unsigned)tile_ID);
        return;
    }
    Emu::move_switch(port, Emu::get_switch(port) == InfoType::PLUS
                               ? OrderType::MOVE_MINUS
                               : OrderType::MOVE_PLUS);
}
