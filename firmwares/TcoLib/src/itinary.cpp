#include "../include/tco/itinary.hpp"

#include "../include/tco/board.hpp"

Itinary *Itinary::plan(Pos start, Tile::Side start_side)
{
    if (Board::is_zone_occupied(Board::get_at(start)->get_zone()))
    {
        return nullptr;
    }
    Itinary *res = new Itinary;
    if (res->rec(start, start_side))
    {
        return res;
    }
    delete res;
    return nullptr;
}

bool Itinary::rec(Pos curr, Tile::Side next_side)
{
    Tile *current_tile = Board::get_at(curr);
    if (Board::is_zone_occupied(current_tile->get_zone()))
    {
        return false;
    }
    tiles_.push_back(current_tile);
    if (current_tile->get_signal() && current_tile->signal_applies())
    {
        return true;
    }
    Tile *next_tile = Board::get_at_side(curr, next_side);
    Tile::Side next_next_side = next_tile->get_exit(Tile::opposite(next_side));
    return rec(next_tile->get_pos(), next_side);
}
