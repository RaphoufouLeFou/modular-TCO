#ifndef _SWITCH_H_
#define _SWITCH_H_

#include <stdint.h>

#include "config.hpp"
#include "tile.hpp"

class Tile;

class Switch
{
public:
    enum class position
    {
        PLUS,
        MINUS,
        MOVING,
        ERROR,
        UNKNOWN,
    };

    Switch(uint8_t id = UINT8_ERROR);

    Switch(const Switch &) = default;
    Switch(Switch &&) = default;
    Switch &operator=(const Switch &) = default;
    Switch &operator=(Switch &&) = default;

    void set_position(position s);
    position get_position();

    void set_id(uint8_t id);
    uint8_t get_id();

    void set_locked(bool locked);
    bool is_locked();

    void set_tile(Tile *tile);
    Tile *get_tile();

    // true if order is success
    bool switch_position();

private:
    bool locked_;
    position position_ = position::PLUS;
    uint8_t id_;
    Tile *tile_ = nullptr;
};

#endif // _SWITCH_H_
