#include "../include/tco/itinary.hpp"

#include "../include/tco/board.hpp"
#include "../include/tco/logic.hpp"
#include <algorithm>

static Side get_exit(Tile *t, Side entry, Side &cross)
{
    if (t->get_type() != Tile::Type::Crossing)
    {
        return t->get_exit(entry);
    }

    const Side south = Tile::rotate(Side::South, t->get_quarter_turns());
    if (entry == south)
    {
        const Side res = Tile::opposite(cross);
        cross = Side::None;
        return res;
    }
    if (entry == Tile::opposite(south))
    {
        return Side::None;
    }
    cross = entry;
    return south;
}

Itinary *Itinary::plan(Pos start, Side start_side)
{
    Tile *tile = Board::get_at(start);
    if (!tile)
    {
        return nullptr;
    }

    Tile *next_tile = Board::get_at_side(start, start_side);    
    if (!next_tile)
    {
        return nullptr;
    }

    Side cross = Side::None;
    Side next_next_side = get_exit(next_tile, Tile::opposite(start_side), cross);

    Itinary *res = new Itinary;
    res->start_zone_ = tile->get_zone();
    res->zones_.push_back(tile->get_zone());
    res->add_zones_behind(tile, start_side);
    res->start_ = res->zones_.size() - 1;
    res->reached_ = res->start_;
    if (res->rec(tile->get_zone(), next_tile->get_pos(), next_next_side, true, cross))
    {
        return res;
    }
    delete res;
    return nullptr;
}

bool Itinary::is_plan_free(Pos start, Side start_side)
{
    Tile *tile = Board::get_at(start);
    if (!tile)
    {
        return false;
    }

    Tile *next_tile = Board::get_at_side(start, start_side);    
    if (!next_tile)
    {
        return false;
    }
    Side cross = Side::None;
    Side next_next_side = get_exit(next_tile, Tile::opposite(start_side), cross);

    Itinary *res = new Itinary;
    res->start_zone_ = tile->get_zone();
    if (res->rec(tile->get_zone(), next_tile->get_pos(), next_next_side, false, cross))
    {
        delete res;
        return true;
    }
    delete res;
    return false;
}

Signal *Itinary::get_next_signal(Tile *start, Side start_side, bool &has_diversion)
{
    Tile *tile = start;
    Side side = start_side;
    Side cross = Side::None;
    while (side != Side::None)
    {
        tile = Board::get_at_side(tile->get_pos(), side);
        if (!tile)
        {
            return nullptr;
        }
        side = get_exit(tile, Tile::opposite(side), cross);

        if (tile->get_signal() && tile->signal_applies(side))
        {
            return tile->get_signal();
        }
        if (Switch *s = tile->get_switch();
            s && s->get_position() == Switch::position::MINUS)
        {
            has_diversion = true;
        }
    }
    return nullptr;
}

bool Itinary::rec(uint8_t start_zone, Pos curr, Side next_side, bool check_reserved, Side cross)
{
    if (next_side == Side::None)
    {
        return false;
    }
    Tile *current_tile = Board::get_at(curr);
    const uint8_t zone = current_tile->get_zone();

    if (check_reserved && current_tile->is_reserved())
    {
        return false;
    }
    if (zone != start_zone)
    {
        if (Board::is_zone_occupied(zone)
            || (check_reserved && Board::is_zone_reserved(zone)))
        {
            return false;
        }
        start_zone = UINT8_ERROR;
        if (zones_.empty() || zones_.back() != zone)
        {
            zones_.push_back(zone);
        }
    }

    tiles_.push_back(current_tile);
    if (current_tile->get_signal() && current_tile->signal_applies(next_side))
    {
        target_ = current_tile->get_signal();
        return true;
    }
    Tile *next_tile = Board::get_at_side(curr, next_side);
    if (!next_tile)
    {
        return false;
    }
    Side next_next_side = get_exit(next_tile, Tile::opposite(next_side), cross);
    return rec(start_zone, next_tile->get_pos(), next_next_side, check_reserved, cross);
}

void Itinary::reserve()
{
    for (auto *t : tiles_)
    {
        t->set_reserved(true);
        t->set_light(Tile::Light::White);
        if (Switch *s = t->get_switch(); s)
        {
            s->set_locked(true);
        }
        if (t->get_zone() != start_zone_)
        {
            Board::set_zone_reserved_status(t->get_zone(), true);
        }
    }
}

void Itinary::destroy()
{
    for (auto *t : tiles_)
    {
        t->set_reserved(false);
        t->set_light(Tile::Light::Red);
        if (Switch *s = t->get_switch(); s)
        {
            s->set_locked(false);
        }
        if (t->get_zone() != start_zone_)
        {
            Board::set_zone_reserved_status(t->get_zone(), false);
        }
    }

    tiles_.clear();
}

const std::vector<Tile *> &Itinary::get_tiles()
{
    return tiles_;
}

uint8_t Itinary::get_start_zone() const
{
    return start_zone_;
}

uint8_t Itinary::get_next_zone() const
{
    const auto it = std::find(zones_.begin(), zones_.end(), start_zone_);
    return it != zones_.end() && it + 1 != zones_.end() ? *(it + 1)
                                                        : UINT8_ERROR;
}

const std::vector<uint8_t> &Itinary::get_zones() const
{
    return zones_;
}

void Itinary::remove_first_zone()
{
    zones_.erase(zones_.begin());
    start_ -= start_ > 0 ? 1 : 0;
    reached_ -= reached_ > 0 ? 1 : 0;
}

bool Itinary::has_zone(uint8_t zone) const
{
    return std::find(zones_.begin(), zones_.end(), zone) != zones_.end();
}

void Itinary::add_zones_behind(Tile *tile, Side side)
{
    if (!Board::is_zone_occupied(tile->get_zone()))
    {
        return;
    }
    Side cross = Side::None;
    side = get_exit(tile, side, cross);
    while (side != Side::None)
    {
        tile = Board::get_at_side(tile->get_pos(), side);
        if (!tile)
        {
            return;
        }
        side = get_exit(tile, Tile::opposite(side), cross);
        if (side == Side::None)
        {
            return;
        }
        if (tile->get_signal() && !tile->signal_applies(side))
        {
            return;
        }
        const uint8_t zone = tile->get_zone();
        if (!Board::is_zone_occupied(zone))
        {
            return;
        }
        if (!has_zone(zone))
        {
            if (Logic::is_expected_elsewhere(nullptr, zone))
            {
                return;
            }
            zones_.insert(zones_.begin(), zone);
        }
        if (tile->get_signal())
        {
            return;
        }
    }
}

bool Itinary::is_same_track(Tile *start, Side start_side, Tile *end)
{
    Tile *tile = start;
    Side cross = Side::None;
    Side side = get_exit(start, start_side, cross);
    while (side != Side::None && tile != end)
    {
        tile = Board::get_at_side(tile->get_pos(), side);
        if (!tile || tile == start)
        {
            return false;
        }
        side = get_exit(tile, Tile::opposite(side), cross);
    }
    return tile == end;
}

Signal *Itinary::get_target() const
{
    return target_;
}

size_t Itinary::get_start_index() const
{
    return start_;
}

void Itinary::update_progress()
{
    while (reached_ + 1 < zones_.size()
           && Board::is_zone_occupied(zones_[reached_ + 1]))
    {
        const auto end = zones_.begin() + reached_ + 1;
        const bool is_back = std::find(zones_.begin(), end, *end) != end;
        if (is_back && Board::is_zone_occupied(zones_[reached_]))
        {
            return;
        }
        reached_++;
        passed_ = passed_ || reached_ > start_;
    }
}

bool Itinary::is_passed() const
{
    return passed_;
}

bool Itinary::is_arrived() const
{
    return reached_ + 1 == zones_.size();
}

bool Itinary::is_first_zone_left() const
{
    if (!passed_ && reached_ == 0)
    {
        return false;
    }
    const bool is_occupied = Board::is_zone_occupied(zones_[0]);
    for (size_t i = 1; i <= reached_; i++)
    {
        if (!is_occupied && Board::is_zone_occupied(zones_[i]))
        {
            return true;
        }
        if (is_occupied && zones_[i] == zones_[0])
        {
            return i > 1;
        }
        if (is_occupied && Board::is_zone_occupied(zones_[i]))
        {
            return false;
        }
    }
    return false;
}

void Itinary::take_zones_behind(const Itinary &previous)
{
    for (size_t i = previous.zones_.size(); i-- > 0;)
    {
        if (!has_zone(previous.zones_[i]))
        {
            zones_.insert(zones_.begin(), previous.zones_[i]);
            start_++;
            reached_++;
        }
    }
}
