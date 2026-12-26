#include "../include/tco/logic.hpp"

#include "../include/tco/board.hpp"
#include "../include/tco/itinary.hpp"

void Logic::Init()
{}

void Logic::Update()
{}

void ButtonPress(uint8_t tile_id)
{
    Tile *start_tile = Board::get_by_id(tile_id);
    if (!start_tile)
    {
        return;
    }
    Itinary *it = Itinary::plan(start_tile->get_pos(),
                                start_tile->get_signal_exit_side());
    if (!it)
    {
        return;
    }
    start_tile->get_signal()->open();
}
