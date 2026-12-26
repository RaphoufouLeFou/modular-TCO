#include "tco/signal.hpp"

#include "device.hpp"
#include "id_managers.hpp"
#include "packets.hpp"

Signal::Signal(uint8_t id)
{
    id_ = id;
    status_ = status::RED;
}

uint32_t status_to_light(Signal::status s, Signal::deviation d)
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
        res |= GREEN | WHITE;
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
    Device::get_by_id(IdManager::get_dID_from_uID(id_))
        ->order(OrderType::CHANGE_LIGHT,
                (IdManager::get_cID_from_uID(id_) << 24)
                    | status_to_light(status_, deviation_));
}

Signal::status Signal::get_status()
{
    return status_;
}

void Signal::set_id(uint8_t id)
{
    id_ = id;
}

uint8_t Signal::get_id()
{
    return id_;
}
