#include "layout.hpp"

static int get_next(int signal, bool &has_diversion)
{
    Tile *t = signals[signal].get_tile();
    has_diversion = false;
    Signal *next = Itinary::get_next_signal(t, get_board_side(t), has_diversion);
    return next ? next->get_id() : -1;
}

static void signal_side()
{
    for (Signal &s : signals)
    {
        const Tile *t = s.get_tile();
        const Side side = get_board_side(t);
        CHECK(t->get_signal_exit_side() == side,
              "tile %d faces %s, its signal %d exits %s of the board, "
              "get_signal_exit_side() gives %s",
              t->get_id(), to_text(t->get_orientation()), s.get_id(),
              to_text(side), to_text(t->get_signal_exit_side()));
        for (uint8_t i = 0; i < 4; i++)
        {
            CHECK(t->signal_applies((Side)i) == ((Side)i == side),
                  "tile %d faces %s, its signal %d exits %s of the board, "
                  "signal_applies(%s) gives %s",
                  t->get_id(), to_text(t->get_orientation()), s.get_id(),
                  to_text(side), to_text((Side)i),
                  to_text(t->signal_applies((Side)i)));
        }
    }
}

static void check_next(bool crossing)
{
    for (int s = 0; s < SIGNAL_COUNT; s++)
    {
        if (USES_CROSSING[s] != crossing)
        {
            continue;
        }
        int first = -1;
        int bad = 0;
        for (int p = 0; p < 16; p++)
        {
            set_switches(p);
            bool diversion = false;
            const int next = get_next(s, diversion);
            const bool expected = DIVERSION[p] >> s & 1;
            if (next != NEXT_SIGNAL[p][s]
                || (next >= 0 && diversion != expected))
            {
                first = first < 0 ? p : first;
                bad++;
            }
        }
        if (!bad)
        {
            continue;
        }

        set_switches(first);
        bool diversion = false;
        const int next = get_next(s, diversion);
        CHECK_TRACE(next == NEXT_SIGNAL[first][s], trace_signal(s),
                    "after signal %d: found signal %d, expected %d (-1: none). "
                    "Wrong for %d of 16 switch positions",
                    s, next, NEXT_SIGNAL[first][s], bad);
        if (next == NEXT_SIGNAL[first][s])
        {
            CHECK_TRACE(diversion == (DIVERSION[first] >> s & 1),
                        trace_signal(s),
                        "after signal %d: has_diversion is %s, expected %s", s,
                        to_text(diversion), to_text(!diversion));
        }
    }
}

static void next_signal()
{
    check_next(false);
}

static void next_signal_crossing()
{
    check_next(true);
}

static void trace_route(int signal, Itinary *it)
{
    print_tiles("tiles of the route", it);
    trace_signal(signal);
}

static void route()
{
    for (int s = 0; s < SIGNAL_COUNT; s++)
    {
        const int next = NEXT_SIGNAL[0][s];
        if (USES_CROSSING[s] || next < 0)
        {
            continue;
        }
        Itinary *it = plan(s);
        CHECK_TRACE(it, trace_route(s, it),
                    "signal %d: refused, the way to signal %d is free", s,
                    next);
        if (it)
        {
            const std::vector<Tile *> &way = it->get_tiles();
            const Tile *end = signals[next].get_tile();
            CHECK_TRACE(!way.empty() && way.back() == end, trace_route(s, it),
                        "signal %d: the route ends at tile %d, expected tile "
                        "%d with signal %d",
                        s, way.empty() ? 0 : way.back()->get_id(),
                        end->get_id(), next);
        }
        delete it;
    }
}

static void waiting_train()
{
    for (int s = 0; s < SIGNAL_COUNT; s++)
    {
        if (USES_CROSSING[s] || NEXT_SIGNAL[0][s] < 0)
        {
            continue;
        }
        const Tile *t = signals[s].get_tile();
        Board::set_zone_occupied_status(t->get_zone(), true);
        Itinary *it = plan(s);
        CHECK_TRACE(it, trace_route(s, it),
                    "signal %d: refused because of the train that waits at "
                    "tile %d. Its zone %d goes on after the signal",
                    s, t->get_id(), t->get_zone());
        delete it;
        Board::set_zone_occupied_status(t->get_zone(), false);
    }
}

static void occupied_route()
{
    Board::set_zone_occupied_status(0, true);
    Itinary *it = plan(9);
    CHECK_TRACE(!it, trace_route(9, it),
                "signal 9: route given with a train in zone 0");
    delete it;
}

static void route_zones()
{
    for (int s = 0; s < SIGNAL_COUNT; s++)
    {
        Itinary *it = plan(s);
        const int next = NEXT_SIGNAL[0][s];
        CHECK_TRACE(it, trace_route(s, it), "signal %d: no route", s);
        if (!it)
        {
            continue;
        }
        CHECK(it->get_start_zone() == get_zone(s),
              "signal %d: get_start_zone() gives %d, expected %d", s,
              it->get_start_zone(), get_zone(s));
        CHECK(it->get_next_zone() == get_zone(next),
              "signal %d: get_next_zone() gives %d, expected %d", s,
              it->get_next_zone(), get_zone(next));
        delete it;
    }
}

static void check_reserved(int signal, Itinary *it, bool expected,
                           const char *when)
{
    for (Tile *t : it->get_tiles())
    {
        CHECK(t->is_reserved() == expected,
              "%s, signal %d: tile %d, is_reserved() gives %s", when, signal,
              t->get_id(), to_text(t->is_reserved()));
        if (Switch *s = t->get_switch())
        {
            CHECK(s->is_locked() == expected,
                  "%s, signal %d: switch %d, is_locked() gives %s", when,
                  signal, s->get_id(), to_text(s->is_locked()));
        }
    }
    const int start = get_zone(signal);
    const int next = get_zone(NEXT_SIGNAL[0][signal]);
    CHECK(Board::is_zone_reserved(next) == expected,
          "%s, signal %d: zone %d, is_zone_reserved() gives %s", when, signal,
          next, to_text(!expected));
    CHECK(!Board::is_zone_reserved(start),
          "%s, signal %d: its own zone %d is reserved", when, signal, start);
}

static void reserve()
{
    for (int s = 0; s < SIGNAL_COUNT; s++)
    {
        Itinary *it = plan(s);
        CHECK(it, "signal %d: no route", s);
        if (!it)
        {
            continue;
        }
        it->reserve();
        check_reserved(s, it, true, "after reserve()");
        it->destroy();
        check_reserved(s, it, false, "after destroy()");
        delete it;
    }
}

static void own_route_is_free()
{
    for (int s = 0; s < SIGNAL_COUNT; s++)
    {
        Itinary *it = plan(s);
        if (!it)
        {
            continue;
        }
        it->reserve();
        const Tile *t = signals[s].get_tile();
        CHECK_TRACE(Itinary::is_plan_free(t->get_pos(), get_board_side(t)),
                    trace_route(s, it),
                    "signal %d: is_plan_free() is false on its own route", s);
        Itinary *other = plan(s);
        CHECK(!other, "signal %d: plan() gives a route already reserved", s);
        delete other;
        it->destroy();
        delete it;
    }
}

static void one_zone()
{
    for (Tile &t : tiles)
    {
        t.set_zone(0);
    }
    Itinary *it = plan(9);
    CHECK_TRACE(it && it->get_tiles().back() == signals[2].get_tile(),
                trace_route(9, it),
                "signal 9: the route must stop at signal 2, in the same zone");
    delete it;
}

static void no_zone()
{
    for (Tile &t : tiles)
    {
        t.set_zone(t.get_zone() == 0 ? UINT8_ERROR : t.get_zone());
    }
    Itinary *it = plan(9);
    CHECK_TRACE(!it, trace_route(9, it),
                "signal 9: route given on tiles without power module");
    delete it;
}

static void board_edge()
{
    Tile line(0x63100000);
    Board::tiles_[0][0] = &line;
    bool diversion = false;
    CHECK(!Itinary::get_next_signal(&line, Side::West, diversion),
          "tile 99 leads out of the board, a signal was found");
    Itinary *it = Itinary::plan(Pos(0, 0), Side::West);
    CHECK_TRACE(!it, print_tiles("tiles of the route", it),
                "tile 99 leads out of the board, a route was given");
    delete it;
}

int main(int argc, char **argv)
{
    static const Test tests[] = {
        { "signal_side", signal_side,
          "Tile::get_signal_exit_side(), Tile::signal_applies()",
          "the signal side turns with the tile" },
        { "next_signal", next_signal,
          "Itinary::get_next_signal()",
          "finds the same signal as the real track, for each switch position" },
        { "next_signal_crossing", next_signal_crossing,
          "Itinary::get_next_signal(), get_exit()",
          "same thing for the ways that use the crossing" },
        { "route", route,
          "Itinary::plan(), Itinary::rec()",
          "the route goes up to the next signal" },
        { "route_zones", route_zones,
          "Itinary::get_start_zone(), Itinary::get_next_zone()",
          "the zone of the signal, then the one after it" },
        { "waiting_train", waiting_train,
          "Itinary::rec()",
          "a train waiting at the signal does not block its own route" },
        { "occupied_route", occupied_route,
          "Itinary::rec()",
          "no route to a zone with a train" },
        { "reserve", reserve,
          "Itinary::reserve(), Itinary::destroy()",
          "tiles, switches and next zone, but not the zone of the signal" },
        { "own_route_is_free", own_route_is_free,
          "Itinary::is_plan_free()",
          "a signal is not blocked by its own route" },
        { "one_zone", one_zone,
          "Itinary::rec()",
          "the route stops at the next signal, even in the start zone" },
        { "no_zone", no_zone,
          "Board::is_zone_occupied()",
          "no route without power module" },
        { "board_edge", board_edge,
          "Itinary::plan(), Itinary::get_next_signal()",
          "a track that leaves the board does not crash" },
    };
    const int res = run_tests(tests, argc, argv, load_panel);
    clear_panel();
    return res;
}
