#include "../include/tco/logic.hpp"

#include "../include/tco/board.hpp"
#include "../include/tco/itinary.hpp"

void Logic::Init(int signals, int switches, int detectors, int powerModules)
{
    signals_.reserve(signals);
    switches_.reserve(switches);
    detectors_.reserve(detectors);
    powerModules_.reserve(powerModules);
}

void Logic::Update()
{
    for(auto* s : signals_)
    {
        UpdateSignal(s);
    }
}

void Logic::ButtonPress(uint8_t tile_id, bool pressed)
{
    if (!pressed)
    {
        return;
    }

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

    for(Tile *t : it.get_tiles())
    {
        t->set_light(Tile::Light::White);
    }

    start_tile->get_signal()->open();
}

void Logic::UpdateSignal(Signal* s)
{
    if(!s->is_opended())
    {
        return;
    }

    Tile *start_tile = Board::get_by_id(tile_id);
    if (!start_tile)
    {
        return;
    }
    
    bool has_diversion = false;
    Signal* next_signal = Itinary::get_next_signal(start_tile, start_tile->get_signal_exit_side(), has_diversion);
    if (!next_signal)
    {
        s->close();
        return;
    }

    Signal::status stat = Signal::status::RED;
    
    if (next_signal->is_opended())
    {
        stat = Signal::status::GREEN;
    }
    else
    {
        stat = Signal::status::WARN;
    }
    s->set_status(
        next_signal->is_opended() ? Signal::status::GREEN : Signal::status::WARN,
        has_diversion ? Signal::deviation::DEV60 : Signal::deviation::OFF
    ); 
    
}