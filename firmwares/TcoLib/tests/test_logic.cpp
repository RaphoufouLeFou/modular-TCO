#include "layout.hpp"

static void check_light(int tile, Tile::Light expected, const char *why)
{
    const Tile::Light light = Board::get_by_id(tile)->get_light();
    CHECK(light == expected, "tile %d is %s, expected %s: %s", tile,
          to_text(light), to_text(expected), why);
}

static void green_button()
{
    Logic::ButtonPress(3, false);
    CHECK(!signals[9].is_opended(), "signal 9 opened on the button release");
    Logic::ButtonPress(3, true);
    CHECK_TRACE(signals[9].is_opended(), trace_signal(9),
                "tile 3 pressed, signal 9 is still closed");
    check_light(6, Tile::Light::White, "it is on the route");
    check_light(1, Tile::Light::Off, "it is behind the signal");
}

static void turned_button()
{
    Logic::ButtonPress(4, true);
    CHECK_TRACE(signals[5].is_opended(), trace_signal(5),
                "tile 4 pressed, signal 5 is still closed");
    check_light(1, Tile::Light::White, "it is on the route");
    check_light(5, Tile::Light::Off, "it is behind the signal");
}

static void press_black(bool pressed, bool locked, Switch::position expected)
{
    Switch &s = switches[9 - FIRST_SWITCH_PORT];
    s.set_locked(locked);
    const Switch::position before = s.get_position();
    Logic::ButtonPress(7, pressed);
    const Switch::position after = s.get_position();
    CHECK(after == expected,
          "ButtonPress(7, %s)%s: switch 9 went from %s to %s, expected %s",
          to_text(pressed), locked ? " with a locked switch" : "",
          to_text(before), to_text(after), to_text(expected));
    s.set_position(expected);
}

static void black_button()
{
    const Button::Type type = Board::get_by_id(7)->get_button()->get_type();
    CHECK(type == Button::Type::Black_Button, "the button of tile 7 is %s",
          to_text(type));
    press_black(true, false, Switch::position::MINUS);
    press_black(false, false, Switch::position::MINUS);
    press_black(true, false, Switch::position::PLUS);
    press_black(true, true, Switch::position::PLUS);
}

static void black_button_with_train()
{
    Board::set_zone_occupied_status(0, true);
    press_black(true, false, Switch::position::PLUS);
}

static void second_press()
{
    press(9);
    press(9);
    CHECK_TRACE(!signals[9].is_opended(), trace_signal(9),
                "signal 9 pressed twice: still open");
    CHECK(!Board::is_zone_reserved(0), "zone 0 is still reserved");
    CHECK(!Board::get_by_id(4)->is_reserved(), "tile 4 is still reserved");
    CHECK(!switches[3].is_locked(), "switch 9 is still locked");
    press(9);
    CHECK_TRACE(signals[9].is_opended(), trace_signal(9),
                "signal 9 pressed a third time: does not open again");
}

static void stays_open()
{
    for (int s = 0; s < SIGNAL_COUNT; s++)
    {
        load_panel();
        Board::set_zone_occupied_status(get_zone(s), true);
        press(s);
        update();
        CHECK_TRACE(signals[s].is_opended(), trace_signal(s),
                    "signal %d closes by itself, a train waits in its zone "
                    "%d and the way is free", s, get_zone(s));
    }
}

static void open_in_advance()
{
    for (int s = 0; s < SIGNAL_COUNT; s++)
    {
        const int next = NEXT_SIGNAL[0][s];
        for (int order = 0; order < 2 && s != 4; order++)
        {
            load_panel();
            press(order ? next : s);
            update();
            press(order ? s : next);
            update();
            CHECK_TRACE(signals[s].get_status() == Signal::status::GREEN
                            && signals[next].is_opended(),
                        trace_signal(s),
                        "signal %d then %d: signal %d is %s, expected GREEN "
                        "with signal %d open",
                        order ? next : s, order ? s : next, s,
                        to_text(signals[s].get_status()), next);
        }
    }
}

static void check_refused(int first, int second, const char *why)
{
    load_panel();
    press(first);
    update();
    press(second);
    update();
    CHECK_TRACE(signals[first].is_opended() && !signals[second].is_opended(),
                trace_signal(second),
                "signal %d then %d: %s and %s, only the first can open: %s",
                first, second, signals[first].is_opended() ? "open" : "closed",
                signals[second].is_opended() ? "open" : "closed", why);
}

static void refused()
{
    check_refused(0, 2, "face to face");
    check_refused(2, 0, "face to face");
    check_refused(1, 7, "face to face on the crossing");
    check_refused(7, 1, "face to face on the crossing");
    check_refused(0, 3, "both go to zone 0");
    check_refused(9, 3, "both go to zone 0");
    check_refused(1, 4, "both go to zone 2");
}

static void closed_signals()
{
    for (Signal &s : signals)
    {
        Logic::UpdateSignal(&s);
        CHECK(s.get_status() == Signal::status::RED,
              "signal %d (tile %d) is closed, but its status is %s",
              s.get_id(), s.get_tile()->get_id(), to_text(s.get_status()));
    }
}

static void open_with_train()
{
    for (Signal &s : signals)
    {
        if (NEXT_SIGNAL[0][s.get_id()] < 0)
        {
            continue;
        }
        const Tile *t = s.get_tile();
        Board::set_zone_occupied_status(t->get_zone(), true);
        s.open();
        Logic::UpdateSignal(&s);
        CHECK_TRACE(s.get_status() != Signal::status::RED,
                    trace_signal(s.get_id()),
                    "signal %d is open but %s because of the train that waits "
                    "at tile %d. Its zone %d goes on after the signal",
                    s.get_id(), to_text(s.get_status()), t->get_id(),
                    t->get_zone());
        s.close();
        Board::set_zone_occupied_status(t->get_zone(), false);
    }
}

static void train_ahead()
{
    Signal &s = signals[9];
    s.open();
    Board::set_zone_occupied_status(0, true);
    Logic::UpdateSignal(&s);
    CHECK_TRACE(s.get_status() == Signal::status::RED, trace_signal(9),
                "signal 9 is %s with a train after it",
                to_text(s.get_status()));
}

static void check_color(const char *when, Signal::status expected)
{
    Signal &s = signals[9];
    Logic::UpdateSignal(&s);
    CHECK_TRACE(s.get_status() == expected, trace_signal(9),
                "%s: signal 9 is %s, expected %s", when,
                to_text(s.get_status()), to_text(expected));
}

static void signal_colors()
{
    Signal &s = signals[9];
    s.open();
    check_color("signal 2 closed", Signal::status::WARN);
    signals[2].open();
    check_color("signal 2 open", Signal::status::GREEN);
    CHECK(s.get_deviation() == Signal::deviation::OFF,
          "straight way: deviation is %s, expected OFF",
          to_text(s.get_deviation()));
    set_switches(1);
    check_color("switch 6 against the train", Signal::status::RED);
}

static void check_level(int zone, int expected, const char *when)
{
    const int level = powers[zone].get_level();
    CHECK_TRACE(level == expected, print_state(),
                "%s: zone %d has power %d, expected %d", when, zone, level,
                expected);
}

static void route_power()
{
    for (int s = 0; s < SIGNAL_COUNT; s++)
    {
        load_panel();
        press(s);
        const int start = get_zone(s);
        const int next = get_zone(NEXT_SIGNAL[0][s]);
        for (int z = 0; z < POWER_COUNT; z++)
        {
            const bool on = powers[z].get_level() != 0;
            CHECK_TRACE(on == (z == start || z == next), print_state(),
                        "signal %d opened, from zone %d to %d: the power of "
                        "zone %d is %s", s, start, next, z, on ? "on" : "off");
        }
    }
}

static void power_direction()
{
    for (int s = 0; s < SIGNAL_COUNT; s++)
    {
        load_panel();
        press(s);
        const int level = powers[get_zone(s)].get_level();
        CHECK(level * SIGNAL_DIRECTION[s] > 0,
              "signal %d opened: zone %d has power %d, trains need a %s one "
              "to go there", s, get_zone(s), level,
              SIGNAL_DIRECTION[s] > 0 ? "positive" : "negative");
    }
}

static void no_power_module()
{
    powers.clear();
    press(9);
    update();
    CHECK(signals[9].is_opended(), "signal 9 does not open");
}

static void no_stop_detector()
{
    for (Signal &s : signals)
    {
        s.set_stop_det_id(UINT8_ERROR);
        CHECK(!s.get_stop_det(), "signal %d: get_stop_det() is not null",
              s.get_id());
    }
    update();
}

static void other_way_detector()
{
    press(5);
    update();
    Board::set_zone_occupied_status(1, true);
    detectors[6].set_triggered(true);
    update();
    check_level(1, SIGNAL_DIRECTION[5] * INT16_MAX,
                "train from signal 5 to 11, on the detector of signal 9");
}

static void lookup()
{
    for (int i = 0; i < SIGNAL_COUNT; i++)
    {
        CHECK(Logic::signal_from_id(i) == &signals[i],
              "signal_from_id(%d) gives another signal", i);
    }
    for (Switch &s : switches)
    {
        CHECK(Logic::switch_from_id(s.get_id()) == &s,
              "switch_from_id(%d) gives another switch", s.get_id());
    }
    for (Power &p : powers)
    {
        CHECK(Logic::power_from_zone(p.get_id()) == &p,
              "power_from_zone(%d) gives another power module", p.get_id());
    }
    for (Detector &d : detectors)
    {
        CHECK(Logic::detector_from_id(d.get_id()) == &d,
              "detector_from_id(%d) gives another detector", d.get_id());
    }
    CHECK(!Logic::signal_from_id(200), "signal_from_id(200) is not null");
    CHECK(!Logic::switch_from_id(200), "switch_from_id(200) is not null");
    CHECK(!Logic::power_from_zone(200), "power_from_zone(200) is not null");
    CHECK(!Logic::detector_from_id(200), "detector_from_id(200) is not null");
}

static void unknown_tile()
{
    Logic::ButtonPress(200, true);
    Logic::ButtonPress(5, true);
    for (Signal &s : signals)
    {
        CHECK(!s.is_opended(), "signal %d opened", s.get_id());
    }
}

int main(int argc, char **argv)
{
    static const Test tests[] = {
        { "green_button", green_button,
          "Logic::ButtonPress()",
          "a green button opens its signal and lights the route" },
        { "turned_button", turned_button,
          "Logic::ButtonPress()",
          "same thing on a turned tile" },
        { "black_button", black_button,
          "Logic::ButtonPress(), Switch::switch_position()",
          "a black button flips its switch, unless it is locked" },
        { "black_button_with_train", black_button_with_train,
          "Logic::ButtonPress()",
          "a switch does not move under a train" },
        { "second_press", second_press,
          "Logic::ButtonPress(), Signal::close()",
          "a second press closes the signal and frees the route" },
        { "stays_open", stays_open,
          "Logic::UpdateSignal(), Itinary::is_plan_free()",
          "a signal stays open until the train passes" },
        { "open_in_advance", open_in_advance,
          "Itinary::reserve()",
          "two signals in a row can be open, in any order" },
        { "refused", refused,
          "Itinary::rec()",
          "two routes never share a zone or a tile" },
        { "closed_signals", closed_signals,
          "Logic::UpdateSignal()",
          "a closed signal stays red" },
        { "open_with_train", open_with_train,
          "Logic::UpdateSignal()",
          "an open signal lets the waiting train go" },
        { "train_ahead", train_ahead,
          "Logic::UpdateSignal()",
          "a signal is red when a train is in the next zone" },
        { "signal_colors", signal_colors,
          "Logic::UpdateSignal()",
          "yellow before a closed signal, green before an open one" },
        { "route_power", route_power,
          "Logic::ButtonPress(), Power::pair_next_to()",
          "the power is on in the zone of the signal and in the next one" },
        { "power_direction", power_direction,
          "Logic::ButtonPress()",
          "the sign of the power is the direction of the train" },
        { "no_power_module", no_power_module,
          "Logic::ButtonPress(), Logic::power_from_zone()",
          "a zone without power module does not crash" },
        { "no_stop_detector", no_stop_detector,
          "Signal::get_stop_det(), Logic::UpdateSignal()",
          "a signal without stop detector does not crash" },
        { "other_way_detector", other_way_detector,
          "Logic::UpdateSignal()",
          "a detector only stops the trains that go to its signal" },
        { "lookup", lookup,
          "Logic::*_from_id(), Logic::power_from_zone()",
          "finds the right object, or nullptr" },
        { "unknown_tile", unknown_tile,
          "Logic::ButtonPress()",
          "a wrong tile does nothing" },
    };
    const int res = run_tests(tests, argc, argv, load_panel);
    clear_panel();
    return res;
}
