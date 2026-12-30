#include "panel.hpp"
#include "test.hpp"

static void round_trip()
{
    for (uint32_t word : PANEL_TILES)
    {
        const uint32_t res = Tile(word).get_as_compressed();
        CHECK(res == word, "tile %u: 0x%08X became 0x%08X, wrong bits 0x%08X",
              (unsigned)(word >> 24), (unsigned)word, (unsigned)res,
              (unsigned)(res ^ word));
    }
}

static void fields()
{
    Tile t(0x03190080);
    CHECK(t.get_id() == 3, "0x03190080: ID is %d, expected 3", t.get_id());
    CHECK(t.get_type() == Tile::Type::Line,
          "0x03190080: type is %s, expected Line", to_text(t.get_type()));
    CHECK(t.get_orientation() == Tile::Orientation::North,
          "0x03190080: orientation is %s, expected North",
          to_text(t.get_orientation()));
    CHECK(t.get_pos() == Pos(2, 0), "0x03190080: position is (%d,%d), "
          "expected (2,0)", t.get_pos().x_, t.get_pos().y_);
    CHECK(t.get_signal_exit_side() == Side::East,
          "0x03190080: signal side is %s, expected East",
          to_text(t.get_signal_exit_side()));
    CHECK(t.get_button()->get_type() == Button::Type::Green_Button,
          "0x03190080: button is %s, expected Green_Button",
          to_text(t.get_button()->get_type()));

    const Side west = Tile(0x03140080).get_signal_exit_side();
    CHECK(west == Side::West, "0x03140080: signal side is %s, expected West",
          to_text(west));
    const Side none = Tile(0x031C0080).get_signal_exit_side();
    CHECK(none == Side::None, "0x031C0080: signal side is %s, expected None, "
          "3 is not a side", to_text(none));
}

static void empty()
{
    Tile t;
    CHECK(t.get_as_compressed() == 0, "word is 0x%08X, expected 0",
          (unsigned)t.get_as_compressed());
    CHECK(t.get_signal_exit_side() == Side::None,
          "signal side is %s, expected None",
          to_text(t.get_signal_exit_side()));
    CHECK(t.get_button()->get_type() == Button::Type::None,
          "button is %s, expected None",
          to_text(t.get_button()->get_type()));
    CHECK(!t.get_signal(), "get_signal() is not null");
    CHECK(!t.get_switch(), "get_switch() is not null");
}

static void keeps_config()
{
    Signal signal(9);
    Tile t(0x03190080);
    t.set_zone(5);
    t.set_signal(&signal);
    t.get_button()->set_id(12);
    t.set_from_compressed(0x04100000);
    CHECK(t.get_id() == 4, "ID is %d, expected 4", t.get_id());
    CHECK(t.get_zone() == 5, "zone is now %d, expected 5", t.get_zone());
    CHECK(t.get_signal() == &signal, "the signal is lost");
    CHECK(t.get_button()->get_id() == 12,
          "the button ID is now %d, expected 12", t.get_button()->get_id());
}

int main(int argc, char **argv)
{
    static const Test tests[] = {
        { "round_trip", round_trip,
          "Tile::set_from_compressed(), Tile::get_as_compressed()",
          "a word gives back the same word" },
        { "fields", fields, "Tile::set_from_compressed()",
          "each field is read from its bits" },
        { "empty", empty, "Tile::Tile()", "a blank tile has nothing on it" },
        { "keeps_config", keeps_config, "Tile::set_from_compressed()",
          "a new word keeps the zone, the signal and the button ID" },
    };
    return run_tests(tests, argc, argv);
}
