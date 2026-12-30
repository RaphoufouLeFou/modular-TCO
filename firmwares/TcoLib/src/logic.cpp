#include "../include/tco/logic.hpp"

#include "../include/tco/signal.hpp"
#include "../include/tco/board.hpp"
#include "../include/tco/itinary.hpp"

#include <algorithm>

std::vector<Signal> Logic::signals_;
std::vector<Switch> Logic::switches_;
std::vector<Detector> Logic::detectors_;
std::vector<Power> Logic::powers_;

void Logic::Init(int signals, int switches, int detectors, int powerModules)
{
    signals_.reserve(signals);
    switches_.reserve(switches);
    detectors_.reserve(detectors);
    powers_.reserve(powerModules);
}

void Logic::Update()
{
    for(auto& s : signals_)
    {
        UpdateSignal(&s);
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

    if(start_tile->get_button()->get_type() == Button::Type::Green_Button)
    {
        Signal *signal = start_tile->get_signal();
        if (!signal)
        {
            return;
        }
        if (signal->is_opended())
        {
            CancelRoute(signal);
        }
        else
        {
            OpenRoute(signal);
        } 

    }
    else if(start_tile->get_button()->get_type() == Button::Type::Black_Button)
    {
        if (!Board::is_zone_occupied(start_tile->get_zone()))
        {
            if (Switch* s = start_tile->get_switch(); s)
            {

                s->switch_position();
            }
        }
    }
}
bool Logic::is_expected_elsewhere(Signal *s, uint8_t zone)
{
    for (Signal &other : signals_)
    {
        if (&other != s && other.is_train_coming() && other.get_tile()
            && other.get_tile()->get_zone() == zone)
        {
            return true;
        }
    }
    return false;
}

bool Logic::is_crossed(Signal *s, uint8_t zone)
{
    for (Signal &other : signals_)
    {
        const Itinary *it = other.get_itinary();
        if (&other != s && it && it->has_zone(zone) && !it->is_arrived()
            && it->get_target() != s)
        {
            return true;
        }
    }
    return false;
}

bool Logic::is_other_opened(Signal *s, uint8_t zone)
{
    for (Signal &other : signals_)
    {
        if (&other != s && other.is_opended() && other.get_tile()
            && other.get_tile()->get_zone() == zone)
        {
            return true;
        }
    }
    return false;
}

bool Logic::can_open(Signal *s)
{
    Tile *tile = s->get_tile();
    const uint8_t zone = tile->get_zone();
    if (is_other_opened(s, zone) || is_crossed(s, zone))
    {
        return false;
    }
    if (!Board::is_zone_occupied(zone) && !Board::is_zone_reserved(zone))
    {
        return true;
    }

    if (Power *power = power_from_zone(zone);
        power && power->get_level() * s->get_direction() < 0)
    {
        return false;
    }
    if (s->is_train_coming() || !is_expected_elsewhere(s, zone))
    {
        return true;
    }

    for (Signal &other : signals_)
    {
        if (&other != s && other.is_train_coming() && other.get_tile()
            && other.get_tile()->get_zone() == zone
            && other.get_direction() != s->get_direction()
            && Itinary::is_same_track(tile, tile->get_signal_exit_side(),
                                      other.get_tile()))
        {
            return true;
        }
    }
    return false;
}

void Logic::OpenRoute(Signal *s)
{
    Tile *tile = s->get_tile();
    if (!can_open(s))
    {
        return;
    }
    Itinary *it = Itinary::plan(tile->get_pos(), tile->get_signal_exit_side());
    if (!it)
    {
        return;
    }
    for (size_t i = 0; i < it->get_zones().size(); i++)
    {
        if (i != it->get_start_index()
            && is_other_opened(it->get_target(), it->get_zones()[i]))
        {
            delete it;
            return;
        }
    }
    it->reserve();

    Power *start = power_from_zone(tile->get_zone());
    if (start)
    {
        it->set_level_before(start->get_level());
    }

    const std::vector<uint8_t> &zones = it->get_zones();
    for (size_t i = 0; i + 1 < zones.size(); i++)
    {
        const auto end = zones.begin() + i + 1;
        if (std::find(zones.begin(), end, *end) != end)
        {
            continue;
        }
        if (Power *power = power_from_zone(zones[i]); power)
        {
            power->pair_next_to(power_from_zone(zones[i + 1]));
        }
    }
    if (start)
    {
        start->set_level(s->get_direction() * INT16_MAX);
    }

    for (Signal &other : signals_)
    {
        if (other.get_tile() && it->has_zone(other.get_tile()->get_zone())
            && other.get_direction() != s->get_direction())
        {
            other.set_train_coming(false);
        }
    }

    Signal *next = it->get_target();
    next->set_train_coming(true);
    if (next->is_opended() && next->get_itinary())
    {
        next->get_itinary()->set_level_before(s->get_direction() * INT16_MAX);
    }
    s->open(it);
}

void Logic::CancelRoute(Signal *s)
{
    const uint8_t start_zone = s->get_tile()->get_zone();
    if (Itinary *it = s->get_itinary(); it)
    {
        Signal *next = it->get_target();
        next->set_train_coming(false);
        if (next->is_opended() && next->get_itinary())
        {
            next->get_itinary()->set_level_before(0);
        }

        const std::vector<uint8_t> &zones = it->get_zones();
        for (size_t i = it->get_start_index() + 1; i < zones.size(); i++)
        {
            Power *power = power_from_zone(zones[i]);
            if (!power || zones[i] == start_zone)
            {
                continue;
            }
            power->unpair_prev();
            power->set_level(0);
            if (zones[i] != zones.back())
            {
                power->unpair_next();
            }
        }
        if (Power *start = power_from_zone(start_zone); start)
        {
            const bool is_used = Board::is_zone_occupied(start_zone)
                || Board::is_zone_reserved(start_zone);
            const bool is_stopped = !is_used || it->is_near_signal()
                || !s->get_stop_det();
            start->set_level(is_stopped ? 0 : it->get_level_before());
        }
    }
    if (Board::is_zone_occupied(start_zone))
    {
        s->set_train_coming(true);
    }
    s->close();
}

void Logic::PassSignal(Signal *s)
{
    for (Signal &other : signals_)
    {
        Itinary *previous = other.get_itinary();
        if (&other != s && previous && !other.is_opended()
            && previous->get_target() == s && s->get_itinary())
        {
            s->get_itinary()->take_zones_behind(*previous);
            other.close();
        }
    }
    s->pass();
    s->set_train_coming(false);
}

void Logic::UpdateSignal(Signal *s)
{
    Tile *start_tile = s->get_tile();
    if (!start_tile)
    {
        return;
    }
    Power *power = power_from_zone(start_tile->get_zone());
    Detector *det = s->get_stop_det();
    Itinary *it = s->get_itinary();

    if (it)
    {
        it->update_progress();
        FreeZonesBehind(it);
    }
    if (!s->is_opended())
    {
        if (power && s->is_train_coming() && det && det->is_triggered())
        {
            power->set_level(0);
        }
        if (it)
        {
            if (it->is_arrived())
            {
                it->destroy();
            }
            if (it->get_zones().size() == 1)
            {
                s->close();
            }
        }
        return;
    }

    const bool is_free = Itinary::is_plan_free(
        start_tile->get_pos(), start_tile->get_signal_exit_side());
    if (it && it->is_arrived())
    {
        Detector *end = it->get_target()->get_stop_det();
        if (end && end->is_triggered())
        {
            PassSignal(s);
            return;
        }
    }
    if (it ? it->is_passed() : !is_free)
    {
        PassSignal(s);
        return;
    }
    if (it)
    {
        const bool is_triggered = det && det->is_triggered();
        it->set_near_signal(
            is_triggered
            || (it->is_near_signal()
                && (Board::is_zone_occupied(start_tile->get_zone())
                    || (det && Board::is_zone_occupied(det->get_zone())))));
    }

    bool has_diversion = false;
    Signal *next_signal = Itinary::get_next_signal(
        start_tile, start_tile->get_signal_exit_side(), has_diversion);
    if (!next_signal || !is_free)
    {
        CancelRoute(s);
        return;
    }

    s->set_status(
        next_signal->is_opended() ? Signal::status::GREEN : Signal::status::WARN,
        has_diversion ? Signal::deviation::DEV60 : Signal::deviation::OFF
    );
}

Signal* Logic::signal_from_id(uint8_t id)
{
    for(auto &i : signals_)
    {
        if (i.get_id() == id)
        {
            return &i;
        }
    }
    return nullptr;
}
Switch* Logic::switch_from_id(uint8_t id)
{
    for(auto &i : switches_)
    {
        if (i.get_id() == id)
        {
            return &i;
        }
    }
    return nullptr;
}
Power* Logic::power_from_zone(uint8_t zone)
{
    for(auto &i : powers_)
    {
        if (i.get_id() == zone)
        {
            return &i;
        }
    }
    return nullptr;
}
Detector* Logic::detector_from_id(uint8_t id)
{
    for(auto &i : detectors_)
    {
        if (i.get_id() == id)
        {
            return &i;
        }
    }
    return nullptr;
}

void Logic::FreeZonesBehind(Itinary *it)
{
    while (it->is_first_zone_left())
    {
        const uint8_t zone = it->get_zones()[0];
        it->remove_first_zone();
        if (Power *power = power_from_zone(zone); power && !it->has_zone(zone))
        {
            power->unpair_next();
            power->unpair_prev();
            power->set_level(0);
        }
    }
}
