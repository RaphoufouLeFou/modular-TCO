#ifndef _ITINARY_H_
#define _ITINARY_H_

#include <cstddef>
#include <cstdint>
#include <stdint.h>
#include <vector>

#include "config.hpp"
#include "pos.hpp"
#include "tile.hpp"

class Signal;
class Tile;

class Itinary
{
public:
    static Itinary *plan(Pos start, Side start_side);
    static bool is_plan_free(Pos start, Side start_side);
    static Signal* get_next_signal(Tile* start, Side start_side, bool& has_diversion);

    const std::vector<Tile *> &get_tiles();

    void destroy();
    void reserve();

    uint8_t get_start_zone() const;
    uint8_t get_next_zone() const;

    const std::vector<uint8_t> &get_zones() const;
    void remove_first_zone();
    bool has_zone(uint8_t zone) const;

    static bool is_same_track(Tile *start, Side start_side, Tile *end);

    Signal *get_target() const;
    size_t get_start_index() const;

    void update_progress();
    bool is_passed() const;
    bool is_arrived() const;
    bool is_first_zone_left() const;
    void take_zones_behind(const Itinary &previous);

    inline void set_level_before(int16_t level)
    {
        level_before_ = level;
    }
    inline int16_t get_level_before() const
    {
        return level_before_;
    }

    inline void set_near_signal(bool near_signal)
    {
        near_signal_ = near_signal;
    }
    inline bool is_near_signal() const
    {
        return near_signal_;
    }

private:
    bool rec(uint8_t start_zone, Pos curr, Side next_side, bool check_reserved, Side cross);
    void add_zones_behind(Tile *tile, Side side);
    std::vector<Tile *> tiles_;
    std::vector<uint8_t> zones_;
    uint8_t start_zone_ = UINT8_ERROR;
    Signal *target_ = nullptr;
    size_t start_ = 0;
    size_t reached_ = 0;
    int16_t level_before_ = 0;
    bool passed_ = false;
    bool near_signal_ = false;
};

#endif // _ITINARY_H_
