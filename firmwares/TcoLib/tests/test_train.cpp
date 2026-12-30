#include "train.hpp"

static bool check_arrived(const Train &train, int from, int to)
{
    const std::vector<Train *> trains = { const_cast<Train *>(&train) };
    CHECK_TRACE(!train.went_back(), trace_train(trains),
                "from signal %d: the train goes backwards, zone %d needs a %s "
                "power", from, train.get_head_zone(),
                SIGNAL_DIRECTION[from] > 0 ? "positive" : "negative");
    CHECK_TRACE(train.get_passed_red() < 0, trace_train(trains),
                "from signal %d: the train passed signal %d, which is red",
                from, train.get_passed_red());
    CHECK_TRACE(!train.is_derailed(), trace_train(trains),
                "from signal %d: the train left the track", from);
    const bool arrived = train.get_last_signal() == from
        && train.get_head_zone() == get_zone(to);
    CHECK_TRACE(arrived, trace_train(trains),
                "from signal %d: the train must stop in zone %d, before "
                "signal %d. It is at tile %d in zone %d",
                from, get_zone(to), to, train.get_head(),
                train.get_head_zone());
    return arrived && !train.went_back() && train.get_passed_red() < 0;
}

static void one_route(int length)
{
    for (int s = 0; s < SIGNAL_COUNT; s++)
    {
        load_panel();
        Train train(s, length);
        sense({ &train });
        press(s);
        run({ &train });
        check_arrived(train, s, NEXT_SIGNAL[0][s]);
        CHECK(signals[s].get_status() == Signal::status::RED,
              "from signal %d: it is %s after the train, expected RED", s,
              to_text(signals[s].get_status()));
    }
}

static void next_signal_stops()
{
    one_route(2);
}

static void long_train()
{
    one_route(5);
}

static void no_press()
{
    for (int s = 0; s < SIGNAL_COUNT; s++)
    {
        load_panel();
        Train train(s);
        const int moves = run({ &train });
        CHECK_TRACE(!moves, trace_train({ &train }),
                    "signal %d is closed, but the train moved by %d tiles", s,
                    moves);
    }
}

static void green_way()
{
    for (int s = 0; s < SIGNAL_COUNT; s++)
    {
        load_panel();
        const int middle = NEXT_SIGNAL[0][s];
        const int last = NEXT_SIGNAL[0][middle];
        if (s == 4)
        {
            continue;
        }
        Train train(s);
        sense({ &train });
        press(middle);
        press(s);
        run({ &train });
        CHECK_TRACE(train.get_last_signal() == middle
                        && train.get_head_zone() == get_zone(last),
                    trace_train({ &train }),
                    "signals %d and %d open: the train must stop before "
                    "signal %d, in zone %d. It is at tile %d",
                    s, middle, last, get_zone(last), train.get_head());
        CHECK_TRACE(train.get_passed_red() < 0, trace_train({ &train }),
                    "signals %d and %d open: the train passed signal %d, "
                    "which is red", s, middle, train.get_passed_red());
    }
}

static void power_off_behind()
{
    for (int s = 0; s < SIGNAL_COUNT; s++)
    {
        load_panel();
        const int next = NEXT_SIGNAL[0][s];
        Train train(s, 2);
        sense({ &train });
        press(next);
        press(s);
        run({ &train });
        if (train.is_in_zone(get_zone(s)))
        {
            continue;
        }
        const int level = powers[get_zone(s)].get_level();
        CHECK_TRACE(!level, print_state(),
                    "the train left zone %d by signal %d, its power is still "
                    "%d", get_zone(s), s, level);
    }
}

static void comes_back()
{
    for (int s = 0; s < SIGNAL_COUNT; s++)
    {
        load_panel();
        Train train(s, 2);
        sense({ &train });
        press(s);
        run({ &train });
        if (!check_arrived(train, s, NEXT_SIGNAL[0][s])
            || train.is_in_zone(get_zone(s)))
        {
            continue;
        }

        const int back = OPPOSITE_SIGNAL[s];
        const int last = NEXT_SIGNAL[0][back];
        train.reverse();
        press(back);
        run({ &train });
        CHECK_TRACE(train.get_head_zone() == get_zone(last)
                        && !train.went_back(),
                    trace_train({ &train }),
                    "arrived by signal %d, then signal %d opened to go back: "
                    "the train must reach zone %d, it is at tile %d",
                    s, back, get_zone(last), train.get_head());
    }
}

static void cancelled()
{
    for (int s = 0; s < SIGNAL_COUNT; s++)
    {
        load_panel();
        const int next = NEXT_SIGNAL[0][s];
        Train train(s, 2);
        sense({ &train });
        press(next);
        press(s);
        train.move();
        sense({ &train });
        press(next);
        run({ &train });
        CHECK_TRACE(train.get_passed_red() < 0, trace_train({ &train }),
                    "signal %d closed again before the train: it passed "
                    "signal %d, which is red", next, train.get_passed_red());
    }
}

static void two_trains()
{
    Train first(9, 2);
    Train second(10, 2);
    const std::vector<Train *> trains = { &first, &second };
    sense(trains);

    press(9);
    run(trains);
    check_arrived(first, 9, 2);
    CHECK_TRACE(second.get_last_signal() < 0, trace_train(trains),
                "signal 10 is closed, but the second train passed it");

    press(10);
    run(trains);
    check_arrived(second, 10, 9);
    CHECK_TRACE(first.get_last_signal() == 9, trace_train(trains),
                "signal 2 is closed, but the first train passed it");

    press(2);
    for (int i = 0; i < 3; i++)
    {
        first.move();
        second.move();
        sense(trains);
    }
    press(9);
    run(trains);
    check_arrived(first, 2, 10);
    CHECK_TRACE(second.get_passed_red() < 0, trace_train(trains),
                "the second train passed signal %d, which is red",
                second.get_passed_red());
}

static int next_random(uint32_t &seed, int count)
{
    seed = seed * 1103515245 + 12345;
    return (int)((seed >> 16) % count);
}

static void long_run()
{
    for (uint32_t seed = 1; seed <= 5; seed++)
    {
        load_panel();
        uint32_t random = seed;
        Train a(9, 2);
        Train b(3, 2);
        const std::vector<Train *> trains = { &a, &b };
        int at[2] = { 9, 3 };
        int behind[2] = { 11, 1 };
        int trips[2] = {};
        int still = 0;
        sense(trains);
        for (int i = 0; i < 3000; i++)
        {
            still++;
            for (int n = 0; n < 2; n++)
            {
                const bool moved = trains[n]->move();
                Signal &s = signals[at[n]];
                still = moved ? 0 : still;
                if (moved && trains[n]->get_last_signal() == at[n])
                {
                    trips[n]++;
                    behind[n] = OPPOSITE_SIGNAL[at[n]];
                    at[n] = NEXT_SIGNAL[get_switches()][at[n]];
                }
                else if (!moved && !s.is_opended())
                {
                    press(at[n]);
                }
                CHECK_TRACE(trains[n]->get_passed_red() < 0
                                && !trains[n]->went_back()
                                && !trains[n]->is_derailed() && at[n] >= 0,
                            trace_train(trains),
                            "run %u, move %d: train %d %s", (unsigned)seed, i,
                            n + 1,
                            trains[n]->went_back()       ? "goes backwards"
                                : trains[n]->is_derailed() ? "left the track"
                                                         : "passed a red signal");
            }
            CHECK_TRACE(a.get_head_zone() != b.get_head_zone(),
                        trace_train(trains),
                        "run %u, move %d: both trains are in zone %d",
                        (unsigned)seed, i, a.get_head_zone());
            if (fail_count)
            {
                return;
            }
            sense(trains);
            const int n = next_random(random, 2);
            if (still > 20 && !signals[at[n]].is_opended())
            {
                std::swap(at[n], behind[n]);
                trains[n]->reverse();
                still = 0;
            }
            if (!next_random(random, 10))
            {
                static const int black[] = { 7, 8, 17, 18 };
                Logic::ButtonPress(black[next_random(random, 4)], true);
            }
        }
        CHECK_TRACE(trips[0] > 20 && trips[1] > 20, trace_train(trains),
                    "run %u: the trains passed %d and %d signals in 3000 "
                    "moves, one is stuck", (unsigned)seed, trips[0], trips[1]);
    }
}

int main(int argc, char **argv)
{
    static const char *code = "Logic::ButtonPress(), Logic::UpdateSignal()";
    static const Test tests[] = {
        { "no_press", no_press, code,
          "a train does not move before a closed signal" },
        { "next_signal_stops", next_signal_stops, code,
          "a train goes to the next signal and stops before it" },
        { "long_train", long_train, code,
          "the last cars do not stop a train that is leaving" },
        { "green_way", green_way, code,
          "a train does not stop at an open signal" },
        { "power_off_behind", power_off_behind, code,
          "the power is off in the zone that the train left" },
        { "comes_back", comes_back, code,
          "a train that waits at a signal can go back" },
        { "cancelled", cancelled, code,
          "a train stops at a signal closed before it arrives" },
        { "two_trains", two_trains, "Power pairs, Logic::UpdateSignal()",
          "a train that stops does not change the other one" },
        { "long_run", long_run, "all of Logic",
          "two trains run for a long time without any problem" },
    };
    const int res = run_tests(tests, argc, argv, load_panel);
    clear_panel();
    return res;
}
