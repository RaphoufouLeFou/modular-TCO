// direct orders to the simulated boards and to the TCO panel
//
// a port is the number typed on a board in the "Circuit" tab, it is also
// the device ID. Answers are the ones of the Switches firmware

#pragma once

#include <cstddef>
#include <cstdint>

#include "packets.hpp"

#ifndef UINT8_ERROR
#    define UINT8_ERROR 255
#endif

namespace Emu
{
    /* ------------------------------------------------------------ boards */

    // NONE if nothing is on this port
    DeviceType get_device(uint8_t port);

    // same as Device::order() and Device::fetch() of the Controller
    StatusType order(uint8_t port, OrderType order, uint32_t value = 0);
    InfoType fetch(uint8_t port, FetchType fetch, uint8_t value = 0);

    /* ----------------------------------------------------------- signals */
    // signal: 0 is the 6 wires one (double yellow), 1 and 2 the 5 wires
    // light: RED, GREEN, WARN, WHITE, DEV30, DEV60

    // one light, the others stay as they are
    StatusType set_light(uint8_t port, uint8_t signal, Light light, bool on);

    // all lights at once, ex: GREEN | WHITE
    StatusType set_lights(uint8_t port, uint8_t signal, uint32_t lights);
    uint32_t get_lights(uint8_t port, uint8_t signal); // last order


    /* ---------------------------------------------------------- switches */

    StatusType move_switch(uint8_t port, OrderType order); // MOVE_*
    InfoType get_switch(uint8_t port); // PLUS, MINUS, MOVING or ERROR

    /* ------------------------------------------------------------- power */

    // full speed is +-32767, the sign is the direction, 0 is off
    StatusType set_power_level(uint8_t port, int16_t level);
    bool is_occupied(uint8_t port); // current sensing of the zone
    bool get_detector(uint8_t port, uint8_t number); // infrared, 0 to 5

    /* --------------------------------------------------------------- IDs */
    // typed in the "IDs" tab, unique per type, same as in get_config().
    // Same role as IdManager: port is the dID, number is the cID.
    // UINT8_ERROR if none. A switch or a power module ID is its port

    uint8_t signal_ID(uint8_t port, uint8_t signal);
    uint8_t detector_ID(uint8_t port, uint8_t number);

    uint8_t signal_port(uint8_t ID);
    uint8_t signal_number(uint8_t ID); // 0 to 2
    uint8_t detector_port(uint8_t ID);
    uint8_t detector_number(uint8_t ID); // 0 to 5

    /* ------------------------------------------------------------- panel */

    // l1 | l2 << 2 | signal << 4
    // l1: track or straight branch, l2: diverging branch.
    // 0 off, 1 red, 2 white, 3 yellow. signal: 0 off, 1 red, 2 green, 3 both
    void set_tile_lights(uint8_t tile_ID, uint16_t state);

    // tiles as Tile::get_as_compressed(). Returns the tile count, even
    // if max is smaller
    size_t get_board(uint32_t *tiles, size_t max);

    // "cfg" v3 message, as JSON. Returns its length
    size_t get_config(char *json, size_t max);

    // links typed in the "Liens" tab, UINT8_ERROR if none.
    // a tile has one signal at most
    uint8_t get_switch_port(uint8_t tile_ID);
    uint8_t get_power_port(uint8_t tile_ID);
    uint8_t get_signal_port(uint8_t tile_ID);
    uint8_t get_signal_number(uint8_t tile_ID); // 0 to 2

    /* --------------------------------------------------------------- log */

    void log(const char *format, ...) __attribute__((format(printf, 1, 2)));
} // namespace Emu

// written by you, called by the page

void setup(); // once, when the panel starts running
void loop(uint32_t now_ms); // every 20 ms of simulated time
void on_button(uint8_t tile_ID, bool pressed); // one button per tile
