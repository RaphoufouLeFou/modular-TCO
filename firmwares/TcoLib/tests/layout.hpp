#pragma once

#include "panel.hpp"
#include "trace.hpp"

inline std::vector<Signal> &signals = Logic::signals_;
inline std::vector<Switch> &switches = Logic::switches_;
inline std::vector<Power> &powers = Logic::powers_;
inline std::vector<Detector> &detectors = Logic::detectors_;
inline std::vector<Tile> tiles;

inline void clear_panel()
{
    for (auto &column : Board::tiles_)
    {
        for (Tile *&t : column)
        {
            t = nullptr;
        }
    }
    for (int zone = 0; zone < MAX_ZONES; zone++)
    {
        Board::set_zone_occupied_status(zone, false);
        Board::set_zone_reserved_status(zone, false);
    }
    for (Signal &s : signals)
    {
        delete s.it_;
    }
    signals.clear();
    switches.clear();
    powers.clear();
    detectors.clear();
    tiles.clear();
}

inline void load_panel()
{
    clear_panel();
    Logic::Init(SIGNAL_COUNT, SWITCH_COUNT, std::size(PANEL_DETECTORS),
                POWER_COUNT);

    tiles.assign(std::begin(PANEL_TILES), std::end(PANEL_TILES));
    for (Tile &t : tiles)
    {
        Board::tiles_[t.get_pos().x_][t.get_pos().y_] = &t;
    }
    for (int i = 0; i < SIGNAL_COUNT; i++)
    {
        signals.emplace_back(i);
        set_direction(signals.back(), SIGNAL_DIRECTION[i]);
    }
    for (int i = 0; i < SWITCH_COUNT; i++)
    {
        switches.emplace_back(FIRST_SWITCH_PORT + i);
    }
    for (int i = 0; i < POWER_COUNT; i++)
    {
        powers.emplace_back(i);
        powers.back().level_ = 0;
    }

    for (const Link &link : PANEL_LINKS)
    {
        Tile *t = Board::get_by_id(link.tile);
        if (link.zone >= 0)
        {
            t->set_zone(link.zone);
        }
        if (link.switch_port >= 0)
        {
            Switch &s = switches[link.switch_port - FIRST_SWITCH_PORT];
            s.set_tile(t);
            t->set_switch(&s);
        }
        if (link.signal >= 0)
        {
            signals[link.signal].set_tile(t);
            t->set_signal(&signals[link.signal]);
        }
    }
    for (const DetectorLink &d : PANEL_DETECTORS)
    {
        detectors.emplace_back(d.id, Board::get_by_id(d.tile)->get_zone());
    }
    for (int i = 0; i < SIGNAL_COUNT; i++)
    {
        signals[i].set_stop_det_id(STOP_DETECTOR[0][i]);
    }
}

inline int get_switches()
{
    int res = 0;
    for (int i = 0; i < SWITCH_COUNT; i++)
    {
        const bool minus =
            switches[i].get_position() == Switch::position::MINUS;
        res |= minus << i;
    }
    return res;
}

inline void set_switches(int positions)
{
    for (int i = 0; i < SWITCH_COUNT; i++)
    {
        switches[i].set_position(positions >> i & 1 ? Switch::position::MINUS
                                                    : Switch::position::PLUS);
    }
    for (int i = 0; i < SIGNAL_COUNT; i++)
    {
        signals[i].set_stop_det_id(STOP_DETECTOR[positions][i]);
    }
}

inline Itinary *plan(int signal)
{
    Tile *t = signals[signal].get_tile();
    return Itinary::plan(t->get_pos(), get_board_side(t));
}

inline int get_tile_id(int signal)
{
    return signals[signal].get_tile()->get_id();
}

inline int get_zone(int signal)
{
    return signals[signal].get_tile()->get_zone();
}

inline void press(int signal)
{
    Logic::ButtonPress(get_tile_id(signal), true);
    Logic::ButtonPress(get_tile_id(signal), false);
}

inline void update()
{
    for (int i = 0; i < 3; i++)
    {
        Logic::Update();
    }
}

inline void print_switches()
{
    printf("    switches:");
    for (Switch &s : switches)
    {
        printf(" %d %s", s.get_id(), to_text(s.get_position()));
    }
    printf("\n");
}

inline void print_state()
{
    printf("    zones:");
    for (Power &p : powers)
    {
        printf("  %d", p.get_id());
        printf("%s", Board::is_zone_occupied(p.get_id()) ? " train" : "");
        printf("%s", Board::is_zone_reserved(p.get_id()) ? " reserved" : "");
        printf(" power %d", p.get_level());
    }
    printf("\n    open signals:");
    for (Signal &s : signals)
    {
        if (s.is_opended())
        {
            printf(" %d", s.get_id());
        }
    }
    printf("\n    triggered detectors:");
    for (Detector &d : detectors)
    {
        if (d.is_triggered())
        {
            printf(" %d", d.get_id());
        }
    }
    printf("\n");
}

inline void trace_signal(int signal)
{
    print_switches();
    print_state();
    print_way(signals[signal].get_tile());
}
