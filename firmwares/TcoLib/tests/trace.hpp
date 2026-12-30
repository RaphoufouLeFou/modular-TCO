#pragma once

#include "test.hpp"

class RightExit
{
public:
    Side get(const Tile *t, Side entry)
    {
        const uint8_t turns = t->get_quarter_turns();
        const Side e = Tile::rotate(entry, (4 - turns) & 0x03);
        Switch *s = t->get_switch();
        const bool minus =
            s && s->get_position() == Switch::position::MINUS;
        Side res = Side::None;

        switch (t->get_type())
        {
        case Tile::Type::Line:
            res = e == Side::West || e == Side::East ? Tile::opposite(e)
                                                     : Side::None;
            break;
        case Tile::Type::Angle:
            res = e == Side::North ? Side::East
                : e == Side::East  ? Side::North
                                   : Side::None;
            break;
        case Tile::Type::Switch:
        case Tile::Type::Switch_Mirror: {
            const Side branch = t->get_type() == Tile::Type::Switch
                ? Side::North
                : Side::South;
            const Side other = minus ? branch : Side::West;
            res = e == Side::East ? other
                : e == other      ? Side::East
                                  : Side::None;
            break;
        }
        case Tile::Type::Crossing:
            if (e == Side::South)
            {
                return Tile::opposite(crossing_entry_);
            }
            crossing_entry_ = entry;
            res = e == Side::North ? Side::None : Side::South;
            break;
        default:
            break;
        }
        return Tile::rotate(res, turns);
    }

private:
    Side crossing_entry_ = Side::None;
};

inline Side get_board_side(const Tile *t)
{
    return Tile::rotate(t->signal_exit_side_, t->get_quarter_turns());
}

inline bool print_step(Tile *t, Side entry, RightExit &right, bool is_first,
                       Side &exit)
{
    const Side expected =
        is_first ? get_board_side(t) : right.get(t, entry);
    const bool is_crossing = t->get_type() == Tile::Type::Crossing;
    exit =
        is_first || is_crossing ? expected : t->get_exit(entry);

    printf("    %4d  %-13s (%2d,%2d)  %-5s -> %-5s  zone %d", t->get_id(),
           to_text(t->get_type()), t->get_pos().x_, t->get_pos().y_,
           is_first ? "" : to_text(entry), to_text(exit), t->get_zone());
    if (Board::is_zone_occupied(t->get_zone()))
    {
        printf(" (train)");
    }
    if (Switch *s = t->get_switch())
    {
        printf("  switch %d %s", s->get_id(), to_text(s->get_position()));
    }
    if (Signal *s = t->get_signal())
    {
        printf("  signal %d%s", s->get_id(),
               is_first                         ? " (start)"
                   : expected == get_board_side(t) ? " (this way)"
                                                   : " (other way)");
    }
    printf("\n");

    if (exit != expected)
    {
        printf("          ^ get_exit(%s) gives %s, the track goes %s\n",
               to_text(entry), to_text(exit), to_text(expected));
        return false;
    }
    if (is_first)
    {
        return exit != Side::None;
    }
    if (t->get_signal() && expected == get_board_side(t))
    {
        printf("          ^ next signal, the way ends here\n");
        return false;
    }
    if (exit == Side::None)
    {
        printf("          ^ no way out: %s\n",
               t->get_switch() ? "the switch is set against the train"
                               : "no track on that side");
        return false;
    }
    return true;
}

inline void print_way(Tile *start)
{
    printf("    the way:\n"
           "    tile  type          (x, y)   in    -> out\n");
    RightExit right;
    Tile *t = start;
    Side entry = Side::None;
    Side exit = Side::None;
    for (int i = 0; i < 60 && print_step(t, entry, right, i == 0, exit); i++)
    {
        t = Board::get_at_side(t->get_pos(), exit);
        entry = Tile::opposite(exit);
        if (!t)
        {
            printf("          ^ nothing after this tile\n");
            return;
        }
    }
}

inline void print_tiles(const char *name, Itinary *it)
{
    printf("    %s:", name);
    if (!it)
    {
        printf(" none, plan() returned nullptr\n");
        return;
    }
    for (Tile *t : it->get_tiles())
    {
        printf(" %d", t->get_id());
    }
    printf("\n");
}
