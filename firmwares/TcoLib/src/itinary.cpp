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

Signal* Itinary::get_next_signal(Tile* start, Tile::Side start_side, bool& has_diversion)
{
    if(next_side == Tile::Side::None)
    {
        return nullptr;
    }
    Tile *next_tile = Board::get_at_side(start->get_pos(), start_side);
    Tile::Side next_next_side = next_tile->get_exit(Tile::opposite(start_side));

    if (next_tile->get_signal() && next_tile->signal_applies())
    {
        return next_tile->get_signal();
    }

    if(Switch* next_switch = next_tile->get_switch(); next_switch && next_switch->get_position() == Switch::position::MINUS)
    {
        has_diversion = true;
    }
    
    return get_next_signal(next_tile, next_next_side, has_diversion);
}

bool Itinary::rec(Pos curr, Tile::Side next_side)
{
    if(next_side == Tile::Side::None)
    {
        return false;
    }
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
    return rec(next_tile->get_pos(), next_next_side);
}
