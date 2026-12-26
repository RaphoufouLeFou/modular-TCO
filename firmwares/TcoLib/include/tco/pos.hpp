#ifndef _POS_H_
#define _POS_H_

#include <cstdint>
#include <stdint.h>

#include "config.hpp"
#include "tile.hpp"

class Pos
{
public:
    Pos(uint8_t x = 0, uint8_t y = 0)
        : x_(x)
        , y_(y)
    {}

    Pos operator+(const Pos &rhs) const
    {
        return Pos(x_ + rhs.x_, y_ + rhs.y_);
    }
    Pos &operator+=(const Pos &rhs)
    {
        x_ += rhs.x_;
        y_ += rhs.y_;
        return *this;
    }

    Pos operator-(const Pos &rhs) const
    {
        return Pos(x_ - rhs.x_, y_ - rhs.y_);
    }
    Pos &operator-=(const Pos &rhs)
    {
        x_ -= rhs.x_;
        y_ -= rhs.y_;
        return *this;
    }

    bool operator==(const Pos &rhs) const
    {
        return (x_ == rhs.x_ && y_ == rhs.y_);
    }

    // neighbour position, may be off the board
    Pos next(Tile::Side s) const
    {
        switch (s)
        {
        case Tile::Side::North:
            return Pos(x_, y_ - 1);
        case Tile::Side::East:
            return Pos(x_ + 1, y_);
        case Tile::Side::South:
            return Pos(x_, y_ + 1);
        case Tile::Side::West:
            return Pos(x_ - 1, y_);
        default:
            return *this;
        }
    }

    bool is_on_board() const
    {
        return x_ < MAX_BOARD_SIZE && y_ < MAX_BOARD_SIZE;
    }

    uint8_t x_;
    uint8_t y_;
};
#endif // _POS_H_
