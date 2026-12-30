#include <new>

#include "layout.hpp"

static void check_power(const char *when, Power &p, int expected)
{
    CHECK(p.get_level() == expected, "%s: power %d is at %d, expected %d",
          when, p.get_id(), p.get_level(), expected);
}

template <typename T>
class Dirty
{
public:
    Dirty()
    {
        memset(memory_, 0x55, sizeof(memory_));
        object_ = new (memory_) T(3);
    }
    T *operator->()
    {
        return object_;
    }

private:
    alignas(T) unsigned char memory_[sizeof(T)];
    T *object_;
};

static void first_values()
{
    Dirty<Power> power;
    CHECK(power->get_level() == 0, "new Power: level is %d, expected 0",
          power->get_level());
    Dirty<Signal> signal;
    CHECK(!signal->get_stop_det(),
          "new Signal: get_stop_det() is a random address, not nullptr");
    CHECK(!signal->get_tile(), "new Signal: get_tile() is not nullptr");
    CHECK(!signal->is_opended(), "new Signal: it is open");
    CHECK(signal->get_status() == Signal::status::RED,
          "new Signal: status is %s, expected RED",
          to_text(signal->get_status()));
    Dirty<Detector> detector;
    CHECK(!detector->is_triggered(), "new Detector: it is triggered");
    CHECK(detector->get_zone() == UINT8_ERROR,
          "new Detector: zone is %d, expected none", detector->get_zone());
    Dirty<Switch> sw;
    CHECK(!sw->is_locked(), "new Switch: it is locked");
    CHECK(!sw->get_tile(),
          "new Switch: get_tile() is a random address, not nullptr");
}

static void ids()
{
    CHECK(Signal(7).get_id() == 7, "Signal(7) has ID %d", Signal(7).get_id());
    CHECK(Switch(7).get_id() == 7, "Switch(7) has ID %d", Switch(7).get_id());
    CHECK(Power(7).get_id() == 7, "Power(7) has ID %d", Power(7).get_id());
    CHECK(Detector(7).get_id() == 7, "Detector(7) has ID %d",
          Detector(7).get_id());
    CHECK(Signal(0).get_id() == 0, "Signal(0) has ID %d", Signal(0).get_id());

    Signal a, b;
    CHECK(a.get_id() != b.get_id(), "two signals without ID both have %d",
          a.get_id());
    a.set_id(9);
    CHECK(a.get_id() == 9, "after set_id(9): ID is %d", a.get_id());
}

static void pair()
{
    Power a(1), b(2);
    a.set_level(0);
    b.set_level(0);
    a.pair_next_to(&b);
    a.set_level(100);
    check_power("1 -> 2, 1 set to 100", a, 100);
    check_power("1 -> 2, 1 set to 100", b, 100);
    b.set_level(-50);
    check_power("1 -> 2, 2 set to -50", a, -50);
    check_power("1 -> 2, 2 set to -50", b, -50);
}

static void pair_prev()
{
    Power a(1), b(2);
    a.set_level(0);
    b.pair_prev_to(&a);
    b.set_level(100);
    check_power("2 paired to its previous 1, 2 set to 100", a, 100);
    a.set_level(30);
    check_power("2 paired to its previous 1, 1 set to 30", b, 30);
}

static void unpair()
{
    for (int side = 0; side < 2; side++)
    {
        Power a(1), b(2);
        a.pair_next_to(&b);
        a.set_level(100);
        side ? b.unpair_prev() : a.unpair_next();
        const char *when = side ? "2.unpair_prev()" : "1.unpair_next()";
        a.set_level(10);
        check_power(when, b, 100);
        b.set_level(20);
        check_power(when, a, 10);
        a.unpair_next();
        a.unpair_prev();
    }
}

static void pair_again()
{
    Power a(1), b(2), c(3);
    a.pair_next_to(&c);
    b.pair_next_to(&c);
    a.set_level(0);
    c.set_level(50);
    check_power("3 now paired to 2, 3 set to 50", b, 50);
    check_power("3 now paired to 2, 3 set to 50", a, 0);
    a.set_level(-10);
    check_power("3 now paired to 2, 1 set to -10", c, 50);
}

static void pair_other()
{
    Power a(1), b(2), c(3);
    a.pair_next_to(&b);
    a.pair_next_to(&c);
    b.set_level(0);
    a.set_level(70);
    check_power("1 now paired to 3, 1 set to 70", c, 70);
    check_power("1 now paired to 3, 1 set to 70", b, 0);
    b.set_level(5);
    check_power("1 now paired to 3, 2 set to 5", a, 70);
}

static void pair_chain()
{
    Power a(1), b(2), c(3);
    a.set_level(0);
    c.set_level(0);
    a.pair_next_to(&b);
    b.pair_next_to(&c);
    b.set_level(60);
    check_power("1 -> 2 -> 3, 2 set to 60", a, 60);
    check_power("1 -> 2 -> 3, 2 set to 60", c, 60);
    a.set_level(0);
    check_power("1 -> 2 -> 3, 1 set to 0", b, 0);
    check_power("1 -> 2 -> 3, 1 set to 0", c, 0);
}

static void pair_null()
{
    Power a(1);
    a.pair_next_to(nullptr);
    a.pair_prev_to(nullptr);
    a.set_level(40);
    check_power("paired to nullptr, 1 set to 40", a, 40);
}

static void level_limits()
{
    Power a(1);
    for (const int level : { INT16_MAX, -INT16_MAX, 1, -1, 0 })
    {
        a.set_level(level);
        check_power("alone", a, level);
    }
}

static void detector()
{
    Detector d(4, 2);
    CHECK(d.get_zone() == 2, "Detector(4, 2): zone is %d", d.get_zone());
    d.set_zone(5);
    CHECK(d.get_zone() == 5, "after set_zone(5): zone is %d", d.get_zone());
    for (const bool on : { true, false })
    {
        d.set_triggered(on);
        CHECK(d.is_triggered() == on, "after set_triggered(%s): "
              "is_triggered() gives %s", to_text(on),
              to_text(d.is_triggered()));
        CHECK(d.is_there_a_train() == on, "after set_triggered(%s): "
              "is_there_a_train() gives %s", to_text(on),
              to_text(d.is_there_a_train()));
    }
}

static void check_position(const char *when, Switch &s, Switch::position p)
{
    CHECK(s.get_position() == p, "%s: position is %s, expected %s", when,
          to_text(s.get_position()), to_text(p));
}

static void switch_moves()
{
    Switch s(6);
    s.set_position(Switch::position::PLUS);
    CHECK(s.switch_position(), "from PLUS: switch_position() gives false");
    check_position("flipped from PLUS", s, Switch::position::MINUS);
    CHECK(s.switch_position(), "from MINUS: switch_position() gives false");
    check_position("flipped from MINUS", s, Switch::position::PLUS);

    s.set_locked(true);
    CHECK(!s.switch_position(), "locked: switch_position() gives true");
    check_position("flipped while locked", s, Switch::position::PLUS);
    s.set_locked(false);

    s.set_position(Switch::position::MOVING);
    CHECK(!s.switch_position(), "moving: switch_position() gives true");
    check_position("flipped while moving", s, Switch::position::MOVING);
}

static void signal_open()
{
    Signal s(5);
    s.open();
    CHECK(s.is_opended(), "after open(): is_opended() gives false");
    s.set_status(Signal::status::GREEN, Signal::deviation::DEV30);
    CHECK(s.get_status() == Signal::status::GREEN, "status is %s",
          to_text(s.get_status()));
    CHECK(s.get_deviation() == Signal::deviation::DEV30, "deviation is %s",
          to_text(s.get_deviation()));
    s.close();
    CHECK(!s.is_opended(), "after close(): is_opended() gives true");
    CHECK(s.get_status() == Signal::status::RED,
          "after close(): status is %s, expected RED",
          to_text(s.get_status()));
    CHECK(s.get_deviation() == Signal::deviation::OFF,
          "after close(): deviation is %s, expected OFF",
          to_text(s.get_deviation()));
}

static void board_zones()
{
    for (int on = 0; on < MAX_ZONES; on++)
    {
        Board::set_zone_occupied_status(on, true);
        Board::set_zone_reserved_status(on, true);
        for (int z = 0; z < MAX_ZONES; z++)
        {
            CHECK(Board::is_zone_occupied(z) == (z == on),
                  "only zone %d has a train, is_zone_occupied(%d) gives %s",
                  on, z, to_text(Board::is_zone_occupied(z)));
            CHECK(Board::is_zone_reserved(z) == (z == on),
                  "only zone %d is reserved, is_zone_reserved(%d) gives %s",
                  on, z, to_text(Board::is_zone_reserved(z)));
        }
        Board::set_zone_occupied_status(on, false);
        Board::set_zone_reserved_status(on, false);
    }
}

static void board_wrong_zone()
{
    for (const int zone : { MAX_ZONES, 200, UINT8_ERROR })
    {
        Board::set_zone_occupied_status(zone, true);
        Board::set_zone_reserved_status(zone, true);
        CHECK(Board::is_zone_occupied(zone),
              "zone %d does not exist, but it is free", zone);
        CHECK(Board::is_zone_reserved(zone),
              "zone %d does not exist, but it is not reserved", zone);
    }
}

static void board_tiles()
{
    for (Tile &t : tiles)
    {
        CHECK(Board::get_by_id(t.get_id()) == &t,
              "get_by_id(%d) gives another tile", t.get_id());
        CHECK(Board::get_at(t.get_pos()) == &t,
              "get_at(%d,%d) does not give tile %d", t.get_pos().x_,
              t.get_pos().y_, t.get_id());
    }
    CHECK(!Board::get_by_id(200), "get_by_id(200) is not null");
    const Pos corner(0, 0);
    CHECK(!Board::get_at_side(corner, Side::North),
          "North of (0,0): not null");
    CHECK(!Board::get_at_side(corner, Side::West), "West of (0,0): not null");
    CHECK(Board::get_at_side(corner, Side::East) == Board::get_by_id(2),
          "East of (0,0): not tile 2");
    CHECK(Board::get_at_side(corner, Side::South) == Board::get_by_id(11),
          "South of (0,0): not tile 11");
}

int main(int argc, char **argv)
{
    static const Test tests[] = {
        { "first_values", first_values, "constructors",
          "every field has a value from the start" },
        { "ids", ids, "constructors, set_id(), get_uid()",
          "keeps the given ID, finds a new one if there is none" },
        { "pair", pair, "Power::pair_next_to(), Power::set_level()",
          "a paired zone gets the same level" },
        { "pair_prev", pair_prev, "Power::pair_prev_to()",
          "same thing from the other side" },
        { "unpair", unpair, "Power::unpair_next(), Power::unpair_prev()",
          "the two zones are free again" },
        { "pair_again", pair_again, "Power::pair_next_to()",
          "a zone paired again forgets the one before" },
        { "pair_other", pair_other, "Power::pair_next_to()",
          "a new pair replaces the old one" },
        { "pair_chain", pair_chain, "Power::set_level()",
          "a level only goes to the neighbours" },
        { "pair_null", pair_null, "Power::pair_next_to()",
          "nullptr does not crash" },
        { "level_limits", level_limits, "Power::set_level()",
          "keeps every level" },
        { "detector", detector, "Detector", "keeps its zone and its state" },
        { "switch_moves", switch_moves, "Switch::switch_position()",
          "flips, unless it is locked or moving" },
        { "signal_open", signal_open, "Signal::open(), Signal::close()",
          "a closed signal is red" },
        { "board_zones", board_zones, "Board, zones",
          "each zone has its own status" },
        { "board_wrong_zone", board_wrong_zone, "Board, zones",
          "a zone that does not exist is never free" },
        { "board_tiles", board_tiles, "Board::get_by_id(), Board::get_at()",
          "finds the right tile, or nullptr" },
    };
    const int res = run_tests(tests, argc, argv, load_panel);
    clear_panel();
    return res;
}
