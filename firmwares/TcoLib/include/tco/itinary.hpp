#ifndef _ITINARY_H_
#define _ITINARY_H_

#include <cstdint>
#include <stdint.h>
#include <vector>

#include "config.hpp"
#include "pos.hpp"
#include "tile.hpp"

class Itinary
{
public:
    static Itinary *plan(Pos start, Tile::Side start_side);

    const std::vector<Tile *> &get_tiles();

private:
    bool rec(Pos curr, Tile::Side next_side);
    std::vector<Tile *> tiles_;
};

#endif // _ITINARY_H_
