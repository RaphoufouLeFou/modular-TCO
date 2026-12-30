#include "train.hpp"

static void load_split_panel()
{
    load_panel();
    for (int id : { 16, 17, 18, 19, 29 })
    {
        Board::get_by_id(id)->set_zone(5);
    }
    powers.reserve(MAX_ZONES);
    powers.emplace_back(5);
    powers.back().level_ = 0;
}

static void press_black(std::initializer_list<int> ids)
{
    for (int id : ids)
    {
        Logic::ButtonPress(id, true);
    }
}

static void check_safe(const std::vector<Train *> &trains, const char *when)
{
    for (const Train *t : trains)
    {
        CHECK_TRACE(t->get_passed_red() < 0, trace_train(trains),
                    "%s: a train passed signal %d, which is red", when,
                    t->get_passed_red());
        CHECK_TRACE(!t->went_back(), trace_train(trains),
                    "%s: a train goes backwards", when);
        CHECK_TRACE(!t->is_derailed(), trace_train(trains),
                    "%s: a train left the track", when);
    }
}

static void waiting_train_in_other_zone()
{
    static const int cases[2][5] = {
        { 7, 17, 9, 8, 2 },
        { 8, 18, 0, 4, 5 },
    };
    for (const auto &c : cases)
    {
        load_split_panel();
        Train first(c[2], 2);
        press_black({ c[0], c[1] });
        sense({ &first });
        press(c[2]);
        run({ &first });

        press_black({ c[0] });
        Train second(c[2], 2);
        const std::vector<Train *> trains = { &first, &second };
        sense(trains);
        press(c[2]);
        run(trains);
        press(c[3]);
        run(trains);
        check_safe(trains, "two trains");
        CHECK_TRACE(first.get_last_signal() == c[3], trace_train(trains),
                    "signal %d is open, but the train did not leave", c[3]);
        CHECK_TRACE(second.get_last_signal() == c[2], trace_train(trains),
                    "signal %d is closed, but the train left", c[4]);
    }
}

static void zone_used_twice()
{
    static const int cases[2][3] = { { 9, 2, 10 }, { 0, 5, 11 } };
    for (const auto &c : cases)
    {
        for (int length = 2; length <= 6; length++)
        {
            load_split_panel();
            press_black({ 7, 8, 17, 18 });
            Train train(c[0], length);
            sense({ &train });
            press(c[1]);
            press(c[0]);
            for (int i = 0; i < 100; i++)
            {
                train.move();
                sense({ &train });
                press_black({ 7, 8, 17, 18 });
            }
            check_safe({ &train }, "zone used twice");
            CHECK_TRACE(train.get_last_signal() == c[1]
                            && train.get_head_zone() == get_zone(c[2]),
                        trace_train({ &train }),
                        "length %d: the train must reach signal %d", length,
                        c[2]);
        }
    }
}

static void cancel_at_any_time()
{
    for (int s = 0; s < SIGNAL_COUNT; s++)
    {
        for (int moves = 0; moves < 12; moves++)
        {
            load_panel();
            Train train(s, 2);
            sense({ &train });
            press(s);
            for (int i = 0; i < moves; i++)
            {
                train.move();
                sense({ &train });
            }
            if (!signals[s].is_opended())
            {
                break;
            }
            press(s);
            run({ &train });
            check_safe({ &train }, "cancelled");
            for (Power &p : powers)
            {
                CHECK_TRACE(!p.get_level(), print_state(),
                            "signal %d cancelled after %d moves: zone %d "
                            "still has power", s, moves, p.get_id());
            }
        }
    }
}

static void other_way_while_moving()
{
    for (int s = 0; s < SIGNAL_COUNT; s++)
    {
        load_panel();
        Train train(s, 2);
        sense({ &train });
        press(s);
        for (int i = 0; i < 100 && signals[s].is_opended(); i++)
        {
            train.move();
            sense({ &train });
        }
        for (int other = 0; other < SIGNAL_COUNT; other++)
        {
            if (SIGNAL_DIRECTION[other] != SIGNAL_DIRECTION[s])
            {
                press(other);
                CHECK(!signals[other].is_opended()
                          || get_zone(other) != train.get_head_zone(),
                      "signal %d opens against a train that left signal %d",
                      other, s);
            }
        }
        run({ &train });
        CHECK_TRACE(!train.went_back(), trace_train({ &train }),
                    "the train from signal %d goes backwards", s);
    }
}

static void wrong_track()
{
    load_panel();
    Train train(9, 2);
    sense({ &train });
    press(9);
    run({ &train });
    press(8);
    run({ &train });
    CHECK(!signals[8].is_opended(),
          "signal 8 opens, but the train of its zone waits at signal 2");
    check_safe({ &train }, "wrong track");
}

static void far_train_is_not_moved()
{
    for (int s = 0; s < SIGNAL_COUNT; s++)
    {
        for (int other = 0; other < SIGNAL_COUNT; other++)
        {
            load_split_panel();
            press_black({ 7, 8, 17, 18 });
            Train train(other, 2);
            sense({ &train });
            if (train.is_in_zone(get_zone(s)))
            {
                continue;
            }
            press(s);
            for (uint8_t zone = 0; zone < MAX_ZONES; zone++)
            {
                CHECK_TRACE(!train.is_in_zone(zone)
                                || !powers[zone].get_level(),
                            trace_train({ &train }),
                            "signal %d gives power to a train at signal %d", s,
                            other);
            }
        }
    }
}

static void switch_moves_after_green()
{
    load_panel();
    Train train(0, 2);
    sense({ &train });
    press(0);
    switches[0].position_ = Switch::position::MOVING;
    run({ &train });
    CHECK(!signals[0].is_opended(), "signal 0 stays open");
    CHECK_TRACE(train.get_last_signal() < 0, trace_train({ &train }),
                "a switch moves, but the train left");
}

int main(int argc, char **argv)
{
    static const char *code = "Logic, Itinary";
    static const Test tests[] = {
        { "waiting_train_in_other_zone", waiting_train_in_other_zone, code,
          "a waiting train does not stop or follow the one that leaves" },
        { "zone_used_twice", zone_used_twice, code,
          "a route can leave a zone and come back to it" },
        { "cancel_at_any_time", cancel_at_any_time, code,
          "a cancelled route stops the train and cuts its zones" },
        { "other_way_while_moving", other_way_while_moving, code,
          "a moving train is never sent back" },
        { "wrong_track", wrong_track, code,
          "a signal does not take the train of another track" },
        { "far_train_is_not_moved", far_train_is_not_moved, code,
          "an open signal gives no power to a train further back" },
        { "switch_moves_after_green", switch_moves_after_green, code,
          "a train does not leave if a switch moves" },
    };
    const int res = run_tests(tests, argc, argv, load_panel);
    clear_panel();
    return res;
}
