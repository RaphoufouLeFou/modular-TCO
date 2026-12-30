#include "../include/tco/board.hpp"

Tile *Board::tiles_[MAX_BOARD_SIZE][MAX_BOARD_SIZE] = { };
bool Board::occupied_zones[UINT8_MAX] = {false};
bool Board::reserved_zones[UINT8_MAX] = {false};

Tile *Board::get_at(Pos p)
{
    return p.is_on_board() ? tiles_[p.x_][p.y_] : nullptr;
}
Tile *Board::get_by_id(uint8_t id)
{
    for (auto &column : tiles_)
    {
        for (Tile *t : column)
        {
            if (t && t->get_id() == id)
            {
                return t;
            }
        }
    }
    return nullptr;
}
Tile *Board::get_at_side(Pos p, Side side)
{
    return get_at(p.next(side));
}

bool Board::is_zone_occupied(uint8_t zone_id)
{
    if (zone_id >= MAX_ZONES)
    {
        return true;
    }
    return occupied_zones[zone_id];
}
void Board::set_zone_occupied_status(uint8_t zone_id, bool status)
{
    if (zone_id >= MAX_ZONES)
    {
        return;
    }
    occupied_zones[zone_id] = status;
}

bool Board::is_zone_reserved(uint8_t zone_id)
{
    if (zone_id >= MAX_ZONES)
    {
        return true;
    }
    return reserved_zones[zone_id];
}
void Board::set_zone_reserved_status(uint8_t zone_id, bool status)
{
    if (zone_id >= MAX_ZONES)
    {
        return;
    }
    reserved_zones[zone_id] = status;
}