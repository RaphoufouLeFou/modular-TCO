#include "emu.hpp"
#include "tco/detector.hpp"
#include "tco/power.hpp"
#include "tco/signal.hpp"
#include "tco/switch.hpp"

static uint32_t get_lamps(Signal::status s, Signal::deviation d)
{
    uint32_t res = 0;
    switch (s)
    {
    case Signal::status::OFF:
        res |= NONE;
        break;
    case Signal::status::RED:
        res |= RED;
        break;
    case Signal::status::GREEN:
        if (d == Signal::deviation::OFF)
        {
            res |= GREEN | WHITE;
        }
        else
        {
            res |= WHITE;
        }
        break;
    case Signal::status::WARN:
        res |= WARN | WHITE;
        break;
    }
    switch (d)
    {
    case Signal::deviation::OFF:
        res |= NONE;
        break;
    case Signal::deviation::DEV30:
        res |= DEV30;
        break;
    case Signal::deviation::DEV60:
        res |= DEV60;
        break;
    }
    return res;
}

void Signal::set_status(status s, deviation d)
{
    status_ = s;
    deviation_ = d;

    const uint8_t port = Emu::signal_port(id_);
    const uint8_t number = Emu::signal_number(id_);
    const uint32_t lamps = get_lamps(s, d);
    if (port != UINT8_ERROR && Emu::get_lights(port, number) != lamps)
    {
        Emu::set_lights(port, number, lamps);
    }
}

void Switch::set_position(position p)
{
    Emu::move_switch(id_, p == position::MINUS ? OrderType::MOVE_MINUS
                                               : OrderType::MOVE_PLUS);
}

Switch::position Switch::get_position()
{
    switch (Emu::get_switch(id_))
    {
    case InfoType::PLUS:
        position_ = position::PLUS;
        break;
    case InfoType::MINUS:
        position_ = position::MINUS;
        break;
    case InfoType::MOVING:
        position_ = position::MOVING;
        break;
    default:
        position_ = position::ERROR;
        break;
    }
    return position_;
}

bool Switch::switch_position()
{
    const position p = get_position();
    if (is_locked() || (p != position::PLUS && p != position::MINUS))
    {
        return false;
    }
    set_position(p == position::PLUS ? position::MINUS : position::PLUS);
    return true;
}

void Power::send(int16_t level)
{
    if (level || level_)
    {
        level_ = level;
        Emu::set_power_level(id_, level);
    }
}

bool Detector::is_there_a_train()
{
    return Emu::get_detector(Emu::detector_port(id_),
                             Emu::detector_number(id_));
}
