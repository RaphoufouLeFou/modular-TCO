#include "../include/tco/signal.hpp"
#include "../include/tco/utils.hpp"
#include "../include/tco/logic.hpp"

__attribute__((weak)) Signal::Signal(uint8_t id)
    : status_(status::RED)
    , deviation_(deviation::OFF)
    , id_(id == UINT8_ERROR ? get_uid() : id)
    , tile_(nullptr)
    , is_open_(false)
    , it_(nullptr)
{}

__attribute__((weak)) void Signal::set_status(status s, deviation d)
{
    status_ = s;
    deviation_ = d;
}
__attribute__((weak)) Signal::status Signal::get_status()
{
    return status_;
}
__attribute__((weak)) Signal::deviation Signal::get_deviation()
{
    return deviation_;
}

__attribute__((weak)) void Signal::set_id(uint8_t id)
{
    id_ = id;
}
__attribute__((weak)) uint8_t Signal::get_id()
{
    return id_;
}

__attribute__((weak)) void Signal::set_stop_det_id(uint8_t id)
{
    stop_det_ = Logic::detector_from_id(id);
}
__attribute__((weak)) Detector* Signal::get_stop_det()
{
    return stop_det_;
}

__attribute__((weak)) void Signal::set_tile(Tile *tile)
{
    tile_ = tile;
}
__attribute__((weak)) Tile *Signal::get_tile()
{
    return tile_;
}
__attribute__((weak)) void Signal::open(Itinary* it)
{
    is_open_ = true;
    if(it_)
    {
        it_->destroy();
        delete it_;
        it_ = nullptr;
    }
    it_ = it;
}
__attribute__((weak)) void Signal::close()
{
    is_open_ = false;
    if(it_)
    {
        it_->destroy();
        delete it_;
        it_ = nullptr;
    }
    set_status(status::RED, deviation::OFF);
}

void Signal::pass()
{
    is_open_ = false;
    set_status(status::RED, deviation::OFF);
}