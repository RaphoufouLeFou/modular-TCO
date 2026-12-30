#pragma once

#include <deque>

#include "layout.hpp"

class Train
{
public:
    Train(int signal, int length = 3) : length_(length)
    {
        Tile *t = signals[signal].get_tile();
        exit_ = get_board_side(t);
        direction_ = SIGNAL_DIRECTION[signal];
        body_.push_back(t);

        RightExit right;
        Side side = right.get(t, exit_);
        while ((int)body_.size() < length)
        {
            t = Board::get_at_side(t->get_pos(), side);
            side = right.get(t, Tile::opposite(side));
            body_.push_back(t);
        }
    }

    int get_power() const
    {
        const Power *p = find_power();
        const int level = p ? const_cast<Power *>(p)->get_level() : 0;
        return level * direction_ > 0 ? 1 : level ? -1 : 0;
    }

    bool move()
    {
        went_back_ = went_back_ || get_power() < 0;
        if (get_power() <= 0)
        {
            return false;
        }
        Tile *head = body_.front();
        Signal *s = head->get_signal();
        if (s && head->signal_applies(exit_))
        {
            if (!s->is_opended())
            {
                passed_red_ = s->get_id();
            }
            last_signal_ = s->get_id();
        }

        Tile *next = Board::get_at_side(head->get_pos(), exit_);
        const Side out = next ? right_.get(next, Tile::opposite(exit_))
                              : Side::None;
        if (out == Side::None)
        {
            derailed_ = true;
            return false;
        }
        exit_ = out;
        body_.push_front(next);
        body_.pop_back();
        return true;
    }

    void reverse()
    {
        body_ = std::deque<Tile *>(body_.rbegin(), body_.rend());
        direction_ = -direction_;

        right_ = RightExit();
        for (size_t i = body_.size() - 1; i > 0; i--)
        {
            for (uint8_t s = 0; s < 4; s++)
            {
                if (Board::get_at_side(body_[i - 1]->get_pos(), (Side)s)
                    == body_[i])
                {
                    exit_ = right_.get(body_[i - 1], (Side)s);
                }
            }
        }
    }

    bool is_on(const Tile *t) const
    {
        for (const Tile *b : body_)
        {
            if (b == t)
            {
                return true;
            }
        }
        return false;
    }
    bool is_in_zone(int zone) const
    {
        for (const Tile *b : body_)
        {
            if (b->get_zone() == zone)
            {
                return true;
            }
        }
        return false;
    }
    int get_head() const
    {
        return body_.front()->get_id();
    }
    int get_head_zone() const
    {
        return body_.front()->get_zone();
    }

    int get_passed_red() const
    {
        return passed_red_;
    }
    int get_last_signal() const
    {
        return last_signal_;
    }
    bool went_back() const
    {
        return went_back_;
    }
    bool is_derailed() const
    {
        return derailed_;
    }

    void print() const
    {
        printf("    train, first car first:");
        for (const Tile *b : body_)
        {
            printf(" %d", b->get_id());
        }
        printf(" (zone %d, power %s)\n", get_head_zone(),
               get_power() > 0       ? "on"
                   : get_power() < 0 ? "in the wrong direction"
                                     : "off");
    }

private:
    const Power *find_power() const
    {
        for (const Power &p : powers)
        {
            if (p.id_ == body_.front()->get_zone())
            {
                return &p;
            }
        }
        return nullptr;
    }

    std::deque<Tile *> body_;
    Side exit_ = Side::None;
    RightExit right_;
    int length_;
    int direction_ = 1;
    int passed_red_ = -1;
    int last_signal_ = -1;
    bool went_back_ = false;
    bool derailed_ = false;
};

inline void sense(const std::vector<Train *> &trains)
{
    for (int zone = 0; zone < MAX_ZONES; zone++)
    {
        bool on = false;
        for (const Train *t : trains)
        {
            on = on || t->is_in_zone(zone);
        }
        Board::set_zone_occupied_status(zone, on);
    }
    const int positions = get_switches();
    for (int i = 0; i < SIGNAL_COUNT; i++)
    {
        signals[i].set_stop_det_id(STOP_DETECTOR[positions][i]);
    }
    for (const DetectorLink &d : PANEL_DETECTORS)
    {
        bool on = false;
        for (const Train *t : trains)
        {
            on = on || t->is_on(Board::get_by_id(d.tile));
        }
        Logic::detector_from_id(d.id)->set_triggered(on);
    }
    Logic::Update();
}

inline int run(const std::vector<Train *> &trains, int most = 100)
{
    int moves = 0;
    sense(trains);
    for (int i = 0, still = 0; i < most && still < 5; i++)
    {
        bool moved = false;
        for (Train *t : trains)
        {
            moved = t->move() || moved;
        }
        moves += moved;
        still = moved ? 0 : still + 1;
        sense(trains);
    }
    return moves;
}

inline void trace_train(const std::vector<Train *> &trains)
{
    for (const Train *t : trains)
    {
        t->print();
    }
    print_switches();
    print_state();
}
