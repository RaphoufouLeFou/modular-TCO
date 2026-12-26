#pragma once

#include <cstddef>
#include <cstdint>

// pre-built board, given to Controller::begin(). Used when the TCO chains
// report nothing. Same format as Tile::get_as_compressed(), corners in the
// comments are relative to the tile

static const uint32_t DEFAULT_BOARD[] = {
    0x01200880, // 1: angle, East, (2, 0)
    0x021400C0, // 2: line, North, (3, 0), signal top right
    0x03120100, // 3: line, North, (4, 0), green button top left
    0x04180140, // 4: line, North, (5, 0), green button top right
    0x05110180, // 5: line, North, (6, 0), signal top left
    0x064301C0, // 6: switch mirror, North, (7, 0), black button top left
    0x07200600, // 7: angle, South, (8, 0)
    0x08200844, // 8: angle, East, (1, 1)
    0x09430484, // 9: switch mirror, South, (2, 1), black button top left
    0x0A1400C4, // 10: line, North, (3, 1), signal top right
    0x0B120104, // 11: line, North, (4, 1), green button top left
    0x0C180144, // 12: line, North, (5, 1), green button top right
    0x0D110184, // 13: line, North, (6, 1), signal top left
    0x0E200DC4, // 14: angle, West, (7, 1)
    0x0F100A04, // 15: line, East, (8, 1)
    0x10200808, // 16: angle, East, (0, 2)
    0x11430448, // 17: switch mirror, South, (1, 2), black button top left
    0x12140088, // 18: line, North, (2, 2), signal top right
    0x131200C8, // 19: line, North, (3, 2), green button top left
    0x14100108, // 20: line, North, (4, 2)
    0x15100148, // 21: line, North, (5, 2)
    0x16180188, // 22: line, North, (6, 2), green button top right
    0x171101C8, // 23: line, North, (7, 2), signal top left
    0x18430A08, // 24: switch mirror, East, (8, 2), black button top left
    0x1910480C, // 25: line, East, (0, 3), signal bottom right
    0x1A140A0C, // 26: line, East, (8, 3), signal top right
    0x1B220010, // 27: angle, North, (0, 4), green button top left
    0x1C100050, // 28: line, North, (1, 4)
    0x1D100090, // 29: line, North, (2, 4)
    0x1E1000D0, // 30: line, North, (3, 4)
    0x1F100110, // 31: line, North, (4, 4)
    0x20100150, // 32: line, North, (5, 4)
    0x21100190, // 33: line, North, (6, 4)
    0x221001D0, // 34: line, North, (7, 4)
    0x23208E10, // 35: angle, West, (8, 4), green button bottom right
};

static const size_t DEFAULT_BOARD_SIZE =
    sizeof(DEFAULT_BOARD) / sizeof(DEFAULT_BOARD[0]);
