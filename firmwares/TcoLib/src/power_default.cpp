#include "../include/tco/power.hpp"
#include "../include/tco/utils.hpp"
#include "../include/tco/logic.hpp"

__attribute__((weak)) Power::Power(uint8_t id)
    : id_(id == UINT8_ERROR ? get_uid() : id)
{}

__attribute__((weak)) void Power::send(int16_t level)
{
    level_ = level;
}

void Power::set_level(int16_t level)
{
    send(level);
    for (Power *p = pair_next_; p && p != this; p = p->pair_next_)
    {
        p->send(level);
    }
    for (Power *p = pair_prev_; p && p != this; p = p->pair_prev_)
    {
        p->send(level);
    }
}

__attribute__((weak)) int16_t Power::get_level()
{
    return level_;
}

__attribute__((weak)) void Power::set_id(uint8_t id)
{
    id_ = id;
}
__attribute__((weak)) uint8_t Power::get_id()
{
    return id_;
}

__attribute__((weak)) void Power::unpair_next()
{
    if (pair_next_)
    {
        pair_next_->pair_prev_ = nullptr;
        pair_next_ = nullptr;
    }
}

__attribute__((weak)) void Power::unpair_prev()
{
    if (pair_prev_)
    {
        pair_prev_->pair_next_ = nullptr;
        pair_prev_ = nullptr;
    }
}

__attribute__((weak)) void Power::pair_next_to(Power *next)
{
    unpair_next();
    if (!next || next == this)
    {
        return;
    }
    next->unpair_prev();
    pair_next_ = next;
    next->pair_prev_ = this;
}

__attribute__((weak)) void Power::pair_prev_to(Power *prev)
{
    if (prev)
    {
        prev->pair_next_to(this);
    }
    else
    {
        unpair_prev();
    }
}