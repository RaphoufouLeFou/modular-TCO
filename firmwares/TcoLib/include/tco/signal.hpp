#ifndef _SIGNAL_H_
#define _SIGNAL_H_

#include <cstdint>
#include <stdint.h>

#include "config.hpp"
#include "detector.hpp"
#include "tile.hpp"

class Signal
{
public:
    enum class status
    {
        OFF,
        RED,
        GREEN,
        WARN,
    };

    enum class deviation
    {
        OFF,
        DEV30,
        DEV60,
    };

    Signal(uint8_t id = UINT8_ERROR);

    Signal(const Signal &) = default;
    Signal(Signal &&) = default;
    Signal &operator=(const Signal &) = default;
    Signal &operator=(Signal &&) = default;

    void set_status(status s, deviation d);
    status get_status();
    deviation get_deviation();

    void set_id(uint8_t id);
    uint8_t get_id();

    void set_tile(Tile *tile);
    Tile *get_tile();

    void open();
    void close();
    inline bool is_opended()
    {
        return is_open_;
    }

private:
    status status_;
    deviation deviation_;
    uint8_t id_;
    Tile *tile_;
    bool is_open_;
};

#endif // _SIGNAL_H_
