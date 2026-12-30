#include "../include/tco/switch.hpp"
#include "../include/tco/utils.hpp"

__attribute__((weak)) Switch::Switch(uint8_t id)
    : locked_(false)
    , position_(position::PLUS)
    , id_(id == UINT8_ERROR ? get_uid() : id)
{}

__attribute__((weak)) void Switch::set_position(position s)
{
    position_ = s;
}
__attribute__((weak)) Switch::position Switch::get_position()
{
    return position_;
}

__attribute__((weak)) void Switch::set_id(uint8_t id)
{
    id_ = id;
}
__attribute__((weak)) uint8_t Switch::get_id()
{
    return id_;
}

__attribute__((weak)) void Switch::set_locked(bool locked)
{
    locked_ = locked;
}
__attribute__((weak)) bool Switch::is_locked()
{
    return locked_;
}

__attribute__((weak)) void Switch::set_tile(Tile *tile)
{
    tile_ = tile;
}
__attribute__((weak)) Tile *Switch::get_tile()
{
    return tile_;
}

    // true if order is success
__attribute__((weak)) bool Switch::switch_position()
{
    if (is_locked())
    {
        return false;
    }

    if (position_ == position::MINUS)
    {
        set_position(position::PLUS);
        return true;
    }

    if (position_ == position::PLUS)
    {
        set_position(position::MINUS);
        return true;
    }
    return false;
}