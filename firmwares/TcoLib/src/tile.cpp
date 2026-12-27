#include "tco/tile.hpp"

Tile::Tile(uint32_t compressed)
{}

uint32_t Tile::get_as_compressed() const
{
    uint32_t res = 0;
    res |= ((uint32_t)ID_ << 24);
    res |= (((uint32_t)type_ & 0x0F) << 20);
    res |= (((uint32_t)addons_[0].get_type() & 0x03) << 18);
    res |= (((uint32_t)addons_[1].get_type() & 0x03) << 16);
    res |= (((uint32_t)addons_[2].get_type() & 0x03) << 14);
    res |= (((uint32_t)addons_[3].get_type() & 0x03) << 12);
    res |= (((uint32_t)orientation_ & 0x03) << 10);
    res |= (((uint32_t)pos_.x_ & 0x0F) << 6);
    res |= (((uint32_t)pos_.y_ & 0x0F) << 2);
    return res;
}

void Tile::set_from_compressed(uint32_t c)
{
    ID_ = ((c >> 24) & 0xFF);
    type_ = (Type)((c >> 20) & 0x0F);
    for (uint8_t i = 0; i < 4; i++)
    {
        const AddOn old = addons_[i];
        addons_[i] =
            AddOn((AddOn::Type)((c >> (18 - 2 * i)) & 0x03), old.get_id());
        addons_[i].set_direction(old.get_direction());
    }
    orientation_ = (Orientation)((c >> 10) & 0x03);
    pos_ = Pos((c >> 6) & 0x0F, (c >> 2) & 0x0F);
}

uint8_t Tile::get_quarter_turns() const
{
    switch (orientation_)
    {
    case Orientation::East:
        return 1;
    case Orientation::South:
        return 2;
    case Orientation::West:
        return 3;
    default:
        return 0;
    }
}

uint8_t Tile::get_track_sides() const
{
    // tile facing North. Both switches: points on the East side
    uint8_t base = 0;
    switch (type_)
    {
    case Type::Line:
        base = side_bit(Side::West) | side_bit(Side::East);
        break;
    case Type::Angle:
        base = side_bit(Side::North) | side_bit(Side::East);
        break;
    case Type::Switch:
        base =
            side_bit(Side::West) | side_bit(Side::East) | side_bit(Side::North);
        break;
    case Type::Switch_Mirror:
        base =
            side_bit(Side::West) | side_bit(Side::East) | side_bit(Side::South);
        break;
    default:
        break;
    }

    uint8_t res = 0;
    for (uint8_t s = 0; s < 4; s++)
    {
        if (base & (1 << s))
        {
            res |= side_bit(rotate((Side)s, get_quarter_turns()));
        }
    }
    return res;
}

Side Tile::get_exit(Side entry) const
{
    if (entry == Side::None)
    {
        return Side::None;
    }

    Switch::position p = Switch::position::UNKNOWN;
    if (switch_)
    {
        p = get_position();
    }
    const uint8_t turns = get_quarter_turns();
    const Side e = rotate(entry, (4 - turns) & 0x03); // tile frame
    Side res = Side::None;

    switch (type_)
    {
    case Type::Line:
        if (e == Side::West || e == Side::East)
        {
            res = opposite(e);
        }
        break;
    case Type::Angle:
        if (e == Side::North)
        {
            res = Side::East;
        }
        else if (e == Side::East)
        {
            res = Side::North;
        }
        break;
    case Type::Switch:
    case Type::Switch_Mirror: {
        const Side branch = type_ == Type::Switch ? Side::North : Side::South;
        if (e == Side::West && p == Switch::position::PLUS)
        {
            res = Side::East;
        }
        if (e == branch && p == Switch::position::MINUS)
        {
            res = Side::East;
        }
        else if (e == Side::East && p == Switch::position::PLUS)
        {
            res = Side::West;
        }
        else if (e == Side::East && p == Switch::position::MINUS)
        {
            res = branch;
        }
        break;
    }
    default:
        break;
    }

    return rotate(res, turns);
}

Tile::Corner Tile::get_board_corner(Corner c) const
{
    // clockwise order
    static const Corner order[4] = { Corner::Top_Left, Corner::Top_Right,
                                     Corner::Bottom_Right,
                                     Corner::Bottom_Left };
    uint8_t i = 0;
    while (order[i] != c)
    {
        i++;
    }
    return order[(i + get_quarter_turns()) & 0x03];
}

uint16_t Tile::get_lights_state() const
{
    uint16_t res = 0;
    res |= ((uint16_t)lights_[0] & 0x03);
    res |= (((uint16_t)lights_[1] & 0x03) << 2);
    for (uint8_t i = 0; i < 4; i++)
    {
        res |= (((uint16_t)addons_[i].get_aspect() & 0x03) << (4 + 2 * i));
    }
    return res;
}

Light Tile::get_light() const
{
    return light_;
}

void Tile::set_light(Light l)
{
    light_ = l;
}