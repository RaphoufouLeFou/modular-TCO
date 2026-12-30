#include "tco/tile.hpp"

#include "tco/board.hpp"

Tile::Tile(uint32_t compressed)
    : zone_(UINT8_ERROR)
    , light_(Light::Off)
    , switch_(nullptr)
    , signal_(nullptr)
{
    set_from_compressed(compressed);
}

uint32_t Tile::get_as_compressed() const
{
    const uint8_t signal = signal_exit_side_ == Side::West ? 1
        : signal_exit_side_ == Side::East                  ? 2
                                                           : 0;

    uint32_t res = 0;
    res |= ((uint32_t)id_ << 24);
    res |= (((uint32_t)type_ & 0x0F) << 20);
    res |= (((uint32_t)signal & 0x03) << 18);
    res |= (((uint32_t)button_.get_type() & 0x03) << 16);
    res |= (((uint32_t)orientation_ & 0x03) << 10);
    res |= (((uint32_t)pos_.x_ & 0x0F) << 6);
    res |= (((uint32_t)pos_.y_ & 0x0F) << 2);
    return res;
}

void Tile::set_from_compressed(uint32_t c)
{
    const uint8_t signal = (c >> 18) & 0x03;

    id_ = (c >> 24) & 0xFF;
    type_ = (Type)((c >> 20) & 0x0F);
    signal_exit_side_ = signal == 1 ? Side::West
        : signal == 2               ? Side::East
                                    : Side::None;
    button_.set_type((Button::Type)((c >> 16) & 0x03));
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
    case Type::Crossing:
        base = side_bit(Side::West) | side_bit(Side::East) | side_bit(Side::South);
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
        p = switch_->get_position();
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

uint8_t Tile::get_zone() const
{
    return zone_;
}
void Tile::set_zone(uint8_t zone)
{
    zone_ = zone;
}

Switch *Tile::get_switch() const
{
    return switch_;
}
void Tile::set_switch(Switch *s)
{
    switch_ = s;
}

Signal *Tile::get_signal() const
{
    return signal_;
}
void Tile::set_signal(Signal* s)
{
    signal_ = s;
}

bool Tile::signal_applies(Side exit_side) const
{
    return exit_side == get_signal_exit_side();
}

Side Tile::get_signal_exit_side() const
{
    return rotate(signal_exit_side_, get_quarter_turns());;
}

void Tile::set_signal_exit_side(Side s)
{
    signal_exit_side_ = s;
}

Tile::Light Tile::get_light() const
{
    return light_;
}

void Tile::set_light(Light l)
{
    light_ = l;
}

bool Tile::is_reserved() const
{
    return reserved_;
}
void Tile::set_reserved(bool reserved)
{
    reserved_ = reserved;
}

Button *Tile::get_button()
{
    return &button_;
}

const Button *Tile::get_button() const
{
    return &button_;
}

void Tile::Update()
{
    if (Board::is_zone_occupied(zone_))
    {
        light_ = Light::Red;
        return;
    }
    else if (light_ != Light::White)
    {
        light_ = Light::Off;
    }
    if (!switch_)
    {
        return;
    }
    auto p = switch_->get_position();
    if(p == Switch::position::PLUS || p == Switch::position::MINUS)
    {
        if (light_ != Light::White)
        {
            light_ = Light::Yellow;
        }
    }
}