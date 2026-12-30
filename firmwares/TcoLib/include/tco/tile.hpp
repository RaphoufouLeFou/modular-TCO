#ifndef _TILE_H_
#define _TILE_H_

#include <cstdint>
#include <stdint.h>
#include <vector>

#include "button.hpp"
#include "config.hpp"
#include "detector.hpp"
#include "pos.hpp"
#include "signal.hpp"
#include "switch.hpp"

class Signal;
class Switch;

class Tile
{
public:

    enum class Light
    {
        Off = 0,
        Red, // zone occupied
        White, // active route
        Yellow, // switch position (switches only), above Red and White
    };

    enum class Type
    {
        Blank,
        Line,
        Angle,
        Switch,
        Switch_Mirror,
        Crossing,
    };

    // drawing faces North, then clockwise: East 90, South 180, West 270
    enum class Orientation
    {
        North,
        South,
        East,
        West,
    };

    // same order as the compressed bits, corners turn with the tile
    enum class Corner
    {
        Top_Right = 0,
        Top_Left,
        Bottom_Right,
        Bottom_Left,
    };

    static constexpr uint8_t MAX_DETECTORS = 4;

    static inline Side opposite(Side s)
    {
        return s == Side::None ? Side::None : (Side)(((uint8_t)s + 2) & 0x03);
    }

    static inline Side rotate(Side s, uint8_t quarter_turns) // clockwise
    {
        return s == Side::None ? Side::None
                               : (Side)(((uint8_t)s + quarter_turns) & 0x03);
    }

    Tile(uint32_t compressed = 0);

    /*

        a tile is compressed as a 32 bit value:

        iiiiiiii tttt uu ll rr bb oo xxxx yyyy 00

        i: id (8 bits)
        t: type (4 bits)
        u: top right addon (2 bits)
        l: top left addon (2 bits)
        r: bottom right addon (2 bits)
        b: bottom left addon (2 bits)
        o: orientation (2 bits)
        x: X position (4 bits)
        y: Y position (4 bits)
        0: unused (2 bits)

    */

    uint32_t get_as_compressed() const;
    void set_from_compressed(uint32_t c); // keeps the config

    uint8_t get_id() const;
    Type get_type() const;
    Pos get_pos() const;
    Orientation get_orientation() const;
    bool is_switch() const;

    uint8_t get_quarter_turns() const;
    uint8_t get_track_sides() const; // side_bit() mask
    Side get_exit(Side entry) const; // None if no track
    Corner get_board_corner(Corner c) const; // where the corner is drawn

    // config
    uint8_t get_zone() const;
    void set_zone(uint8_t zone);

    Switch *get_switch() const;
    void set_switch(Switch *s);

    Signal *get_signal() const;
    void set_signal(Signal *s);

    bool is_reserved() const;
    void set_reserved(bool reserved);

    bool signal_applies(Side exit_side) const;
    Side get_signal_exit_side() const;
    void set_signal_exit_side(Side s);

    const Button *get_button() const;
    Button *get_button();

    void Update();

    Light get_light() const;
    void set_light(Light l);

private:
    uint8_t id_;
    Type type_;
    Pos pos_;
    Orientation orientation_;
    uint8_t zone_;
    bool reserved_ = false;

    Light light_;

    Switch *switch_;
    Button button_;
    Signal *signal_;
    Side signal_exit_side_;
};

#endif // _TILE_H_
