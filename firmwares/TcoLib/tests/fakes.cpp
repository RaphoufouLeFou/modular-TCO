#include "private.hpp"

#define WEAK __attribute__((weak))

WEAK uint8_t Tile::get_id() const
{
    return id_;
}
WEAK Tile::Type Tile::get_type() const
{
    return type_;
}
WEAK Pos Tile::get_pos() const
{
    return pos_;
}
WEAK Tile::Orientation Tile::get_orientation() const
{
    return orientation_;
}
WEAK bool Tile::is_switch() const
{
    return type_ == Type::Switch || type_ == Type::Switch_Mirror;
}
