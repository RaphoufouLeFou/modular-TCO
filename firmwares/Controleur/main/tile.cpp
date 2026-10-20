#include "tile.hpp"

uint8_t Tile::max_ID = 0;

Tile::Tile(Pos pos, Type type)
    : top_left{ AddOn(AddOn::Type::None) }
    , top_right{ AddOn(AddOn::Type::None) }
    , bottom_left{ AddOn(AddOn::Type::None) }
    , bottom_right{ AddOn(AddOn::Type::None) }

{
    pos_ = pos;
    type_ = type;
}

uint32_t Tile::get_as_compressed()
{
    uint32_t res = 0;
    res |= ((ID_ & 0xFF) << 24);
    res |= (((uint8_t)type_ & 0x03) << 22);
    res |= (((uint8_t)top_right.get_type() & 0x03) << 20);
    res |= (((uint8_t)top_left.get_type() & 0x03) << 18);
    res |= (((uint8_t)bottom_right.get_type() & 0x03) << 16);
    res |= (((uint8_t)bottom_left.get_type() & 0x03) << 14);
    res |= (((uint8_t)orientation_ & 0x03) << 12);
    res |= ((pos_.x_ & 0x0F) << 8);
    res |= ((pos_.y_ & 0x0F) << 4);
    res |= ((0 & 0x0F) << 0);
    return res;
}

void Tile::set_from_compressed(uint32_t c)
{
    ID_ = ((c >> 24) & 0xFF);
    type_ = (Type)((c >> 22) & 0x03);
    top_right = AddOn((AddOn::Type)((c >> 20) & 0x03));
    top_left = AddOn((AddOn::Type)((c >> 18) & 0x03));
    bottom_right = AddOn((AddOn::Type)((c >> 16) & 0x03));
    bottom_left = AddOn((AddOn::Type)((c >> 14) & 0x03));
    orientation_ = (Orientation)((c >> 12) & 0x03);
    pos_ = ((c >> 8) & 0x0F);
    pos_ = ((c >> 4) & 0x0F);
}

/*
 // TODO
AddOn *Tile::add_top_left()
{}

AddOn *Tile::add_top_right()
{}

AddOn *Tile::add_bottom_left()
{}

AddOn *Tile::add_bottom_right()
{}
*/
