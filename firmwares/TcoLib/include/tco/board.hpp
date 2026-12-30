#ifndef _TCO_BOARD_H_
#define _TCO_BOARD_H_

#include <string>

#include "config.hpp"
#include "tile.hpp"

class Board
{
public:
    static Tile *get_at(Pos p);
    static Tile *get_by_id(uint8_t id);
    static Tile *get_at_side(Pos p, Side side);

    static bool is_zone_occupied(uint8_t zone_id);
    static void set_zone_occupied_status(uint8_t zone_id, bool status);

    static bool is_zone_reserved(uint8_t zone_id);
    static void set_zone_reserved_status(uint8_t zone_id, bool status);

private:
    static Tile *tiles_[MAX_BOARD_SIZE][MAX_BOARD_SIZE];
    static bool occupied_zones[UINT8_MAX];
    static bool reserved_zones[UINT8_MAX];
};

#endif // _TCO_BOARD_H_
