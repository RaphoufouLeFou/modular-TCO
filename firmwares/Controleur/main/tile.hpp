#pragma once

#include <cstdint>
#include <memory>

#include "addon.hpp"
#include "button.hpp"
#include "config.h"
#include "positions.hpp"

class Tile
{
public:
    enum class Type : uint8_t
    {
        Blank,
        Line,
        Angle,
        Switch,
    };

    enum class Orientation : uint8_t
    {
        North,
        South,
        East,
        West,
    };

    Tile() = delete;
    Tile(Pos pos, Type type = Type::Blank);

    AddOn &add_top_left();
    AddOn &add_top_right();
    AddOn &add_bottom_left();
    AddOn &add_bottom_right();

    /*

        a tile is compressed as a 32 bit value:

        iiiiiiii tt uu ll rr bb oo xxxx yyyy 0000

        i: id (8 bits)
        t: type (2 bits)
        u: top right addon (2 bits)
        l: top left addon (2 bits)
        r: bottom right addon (2 bits)
        b: bottom left addon (2 bits)
        o: orientation (2 bits)
        x: X position (4 bits)
        y: Y position (4 bits)
        0: unused (4 bits)

    */

    uint32_t get_as_compressed();
    void set_from_compressed(uint32_t c);

private:
    static uint8_t max_ID;

    uint8_t ID_;
    Type type_;
    Pos pos_;
    Orientation orientation_;

    AddOn top_left;
    AddOn top_right;
    AddOn bottom_left;
    AddOn bottom_right;
};
