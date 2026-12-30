#pragma once

#include <cstdint>
#include <cstdio>
#include <cstring>
#include <string>
#include <vector>

#define private public
#include "tco/board.hpp"
#include "tco/itinary.hpp"
#include "tco/logic.hpp"
#include "tco/tile.hpp"
#undef private

template <typename T>
auto set_direction(T &signal, int direction, int)
    -> decltype(signal.set_direction(direction), void())
{
    signal.set_direction(direction);
}
template <typename T>
void set_direction(T &, int, long)
{}
template <typename T>
void set_direction(T &signal, int direction)
{
    set_direction(signal, direction, 0);
}
