#ifndef _SIGNAL_H_
#define _SIGNAL_H_

#include <cstdint>
#include <stdint.h>

#include "config.hpp"
#include "detector.hpp"
#include "tile.hpp"
#include "itinary.hpp"

class Tile;
class Itinary;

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

    void set_status(status s, deviation d = deviation::OFF);
    status get_status();
    deviation get_deviation();

    void set_id(uint8_t id);
    uint8_t get_id();

    void set_stop_det_id(uint8_t id);
    Detector* get_stop_det();

    void set_tile(Tile *tile);
    Tile *get_tile();

    void open(Itinary* it = nullptr);
    void close();
    inline bool is_opended()
    {
        return is_open_;
    }

    inline void set_direction(int8_t direction) {
        direction_ = direction;
    }
    inline int8_t get_direction() const {
        return direction_;
    }
    
    inline void set_train_coming(bool coming) {
        train_coming_ = coming;
    }
    inline bool is_train_coming() const {
        return train_coming_;
    }

    void pass();
    inline Itinary *get_itinary()
    {
        return it_;
    }
    
private:
    status status_;
    deviation deviation_;
    uint8_t id_;
    Tile *tile_;
    bool is_open_;
    Itinary* it_ = nullptr;
    Detector* stop_det_ = nullptr;
    int8_t direction_ = 1;
    bool train_coming_ = false;
};

#endif // _SIGNAL_H_
