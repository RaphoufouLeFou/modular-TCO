// TCO logic library, shared by the Controller, the web emulator and the tests
//
// C++17, no ESP-IDF, no threads, no exceptions, no RTTI, no global state.
// One task calls the Controller. Time only comes from begin() and tick().

#pragma once

#include <cstddef>
#include <cstdint>
#include <string>
#include <vector>

#include "packets.hpp"

#ifndef UINT8_ERROR
#    define UINT8_ERROR 255
#endif

#ifndef MAX_BOARD_SIZE
#    define MAX_BOARD_SIZE 16
#endif

namespace Tco
{

    // board sides, not relative to the tile
    enum class Side : uint8_t
    {
        North = 0,
        East,
        South,
        West,
        None,
    };

    inline uint8_t side_bit(Side s)
    {
        return s == Side::None ? 0 : (1 << (uint8_t)s);
    }

    enum class Aspect : uint8_t
    {
        Off = 0,
        Red,
        Green,
        Both,
    };

    enum class LogLevel : uint8_t
    {
        Debug = 0,
        Info,
        Warning,
        Error,
    };

    class Pos
    {
    public:
        Pos(uint8_t x = 0, uint8_t y = 0)
            : x_(x)
            , y_(y)
        {}

        Pos operator+(const Pos &rhs) const
        {
            return Pos(x_ + rhs.x_, y_ + rhs.y_);
        }
        Pos &operator+=(const Pos &rhs)
        {
            x_ += rhs.x_;
            y_ += rhs.y_;
            return *this;
        }

        Pos operator-(const Pos &rhs) const
        {
            return Pos(x_ - rhs.x_, y_ - rhs.y_);
        }
        Pos &operator-=(const Pos &rhs)
        {
            x_ -= rhs.x_;
            y_ -= rhs.y_;
            return *this;
        }

        bool operator==(const Pos &rhs) const
        {
            return (x_ == rhs.x_ && y_ == rhs.y_);
        }

        // neighbour position, may be off the board
        Pos next(Side s) const
        {
            switch (s)
            {
            case Side::North:
                return Pos(x_, y_ - 1);
            case Side::East:
                return Pos(x_ + 1, y_);
            case Side::South:
                return Pos(x_, y_ + 1);
            case Side::West:
                return Pos(x_ - 1, y_);
            default:
                return *this;
            }
        }

        bool is_on_board() const
        {
            return x_ < MAX_BOARD_SIZE && y_ < MAX_BOARD_SIZE;
        }

        uint8_t x_;
        uint8_t y_;
    };

    class AddOn
    {
    public:
        enum class Type : uint8_t
        {
            None = 0,
            Signal,
            Green_Button, // next to a signal (same or touching tile), route
            Black_Button, // switch tiles only, flips the switch
        };

        AddOn(Type t = Type::None, uint8_t id = UINT8_ERROR);

        Type get_type() const;

        uint8_t get_id() const;
        void set_id(uint8_t id);

        // signals only. Side the protected trains go to, the web draws the
        // signal green to red in this direction
        Side get_direction() const;
        void set_direction(Side d);

        Aspect get_aspect() const;
        void set_aspect(Aspect a);

    protected:
        uint8_t ID_;
        Type type_;
        Side direction_;
        Aspect aspect_;
    };

    struct Detector
    {
        uint8_t a = UINT8_ERROR;
        uint8_t b = UINT8_ERROR; // A then B = travel direction
        uint8_t zone = UINT8_ERROR; // power module reading a and b

        bool a_active = false;
        bool b_active = false;
        int8_t direction = 0; // 1: A then B, -1: B then A, 0: unknown
    };

    class Switch
    {
    public:
        enum class Position : uint8_t
        {
            Straight = 0, // PLUS
            Diverging, // MINUS
            Moving,
            Error,
            Unknown, // never reported or offline
        };

        static Position from_info(InfoType info);

        Switch(uint8_t port = UINT8_ERROR, uint8_t tile_ID = UINT8_ERROR);

        uint8_t get_port() const;
        uint8_t get_tile_id() const;

        Position get_position() const;
        void set_position(Position p);

        bool is_online() const;
        void set_online(bool online);

        // locked by an active route, the black button is ignored
        bool is_locked() const;
        void set_locked(bool locked);

    private:
        uint8_t port_;
        uint8_t tile_ID_;
        Position position_;
        bool online_;
        bool locked_;
    };

    class Tile
    {
    public:
        enum class Type : uint8_t
        {
            Blank,
            Line,
            Angle,
            Switch,
            Switch_Mirror,
        };

        // drawing faces North, then clockwise: East 90, South 180, West 270
        enum class Orientation : uint8_t
        {
            North,
            South,
            East,
            West,
        };

        // same order as the compressed bits, corners turn with the tile
        enum class Corner : uint8_t
        {
            Top_Right = 0,
            Top_Left,
            Bottom_Right,
            Bottom_Left,
        };

        static constexpr uint8_t MAX_DETECTORS = 4;

        Tile(uint32_t compressed = 0);

        /*

            a tile is compressed as a 32 bit value:

            iiiiiiii tttt uu ll rr bb oo xxxx yyyy 00

            i: id (8 bits)
            t: type (4 bits)
            u: top right addon (2 bits)
            l: top left addon (2 bits)
            r: bottom right addon (2 bits)
            b: bottom left addon (2 bits)
            o: orientation (2 bits)
            x: X position (4 bits)
            y: Y position (4 bits)
            0: unused (2 bits)

        */

        uint32_t get_as_compressed() const;
        void set_from_compressed(uint32_t c); // keeps the config

        uint8_t get_id() const;
        Type get_type() const;
        Pos get_pos() const;
        Orientation get_orientation() const;
        bool is_switch() const;

        AddOn &get_addon(Corner c);
        const AddOn &get_addon(Corner c) const;

        // track, must match app.js
        uint8_t get_quarter_turns() const;
        uint8_t get_track_sides() const; // side_bit() mask
        Side get_exit(Side entry, Switch::Position p) const; // None if no track
        Corner get_board_corner(Corner c) const; // where the corner is drawn

        // config
        uint8_t get_switch_port() const;
        void set_switch_port(uint8_t port);

        uint8_t get_zone() const; // power module port
        void set_zone(uint8_t zone);

        std::vector<Detector> &get_detectors();
        const std::vector<Detector> &get_detectors() const;

        // lights. 0: l1 (switch: straight), 1: l2 (switch: diverging)
        Light get_light(uint8_t i) const;
        void set_light(uint8_t i, Light l);

        // l1 | l2 << 2 | aspects << 4 + 2 * corner, same as the web
        uint16_t get_lights_state() const;

    private:
        uint8_t ID_;
        Type type_;
        Pos pos_;
        Orientation orientation_;

        AddOn addons_[4];

        uint8_t switch_port_;
        uint8_t zone_;
        std::vector<Detector> detectors_;

        Light lights_[2];
    };

    class Power
    {
    public:
        Power(uint8_t port = UINT8_ERROR);

        uint8_t get_port() const;

        int16_t get_level() const; // sign = direction, 0 = off
        void set_level(int16_t level);

        bool is_occupied() const; // current sensing
        void set_occupied(bool occupied);

        bool is_online() const;
        void set_online(bool online);

    private:
        uint8_t port_;
        int16_t level_;
        bool occupied_;
        bool online_;
    };

    // two neighbour tiles linked by the track
    struct Joint
    {
        uint8_t a = UINT8_ERROR;
        uint8_t b = UINT8_ERROR;
        Side side = Side::None; // side of a facing b
        bool cut = false;
    };

    struct Zone
    {
        uint8_t power = UINT8_ERROR; // power module port
        std::vector<uint8_t> tiles;
        bool occupied = false;
    };

    struct Warning
    {
        enum class Type : uint8_t
        {
            Duplicate_ID,
            Zone_Mixed_Power, // tiles of one zone use different modules
            Zone_Without_Power,
            Zone_Shared_Power, // two zones on the same module
            Stale_Cut, // tiles are no longer linked
            Black_Button_Not_On_Switch,
            Green_Button_Without_Signal,
            Signal_Without_Direction,
            Signal_Direction_Off_Track,
            Switch_Without_Port,
        };

        Type type;
        uint8_t tile_ID = UINT8_ERROR;
        uint8_t detail = 0; // corner, ID... depends on the type
    };

    class Board
    {
    public:
        enum class Source : uint8_t
        {
            None = 0,
            Default, // pre-built fallback board
            Chains, // reported by the TCO chains
        };

        Board();

        void set_from_compressed(const uint32_t *tiles, size_t count, Source s);
        Source get_source() const;

        std::vector<Tile> &get_tiles();
        const std::vector<Tile> &get_tiles() const;
        Tile *get_by_id(uint8_t id);
        Tile *get_at(Pos p);

        // rebuilt when the tiles or the cuts change
        const std::vector<Joint> &get_joints() const;
        const std::vector<Zone> &get_zones() const;
        Zone *get_zone_of(uint8_t tile_ID);

        /*

            config, as the web "cfg" message:

            {"t":"cfg","v":2,
             "tiles":[{"id":20,"a":[-1,-1,12,-1],"sd":[1,-1,-1,-1],
                       "sw":3,"z":5,"det":[[5,20,21]]}],
             "cuts":[[6,8],[22,23]]}

            a: addon IDs, sd: signal directions (Side), corner order
            sw: switch port, z: power module port, det: [zone, a, b]
            -1 or missing: not set. v1 (det [a, b]) still loads, zone = z

        */

        // keeps the config of tiles that are not on the board
        bool load_config(const char *json, size_t len,
                         std::string *error = nullptr);
        std::string get_config() const; // same config gives the same text

        bool is_cut(uint8_t a, uint8_t b) const;
        void set_cut(uint8_t a, uint8_t b, bool cut);

        const std::vector<Warning> &get_warnings() const;

    private:
        Source source_;
        std::vector<Tile> tiles_;
        std::vector<Joint> joints_;
        std::vector<Zone> zones_;
        std::vector<Warning> warnings_;
    };

    class Route
    {
    public:
        enum class State : uint8_t
        {
            Active, // white, start signal green
            Releasing, // train passed the signal, zones freed one by one
        };

        // why a green button press was refused, sent to the web as a "msg"
        enum class Result : uint8_t
        {
            Ok = 0,
            No_Signal,
            No_Next_Signal, // dead end or off the board
            Zone_Occupied,
            Switch_Not_Settled, // moving, error or unknown
            Conflict, // crosses an active route
            Already_Active,
        };

        struct Step
        {
            uint8_t tile_ID = UINT8_ERROR;
            Side entry = Side::None;
            Side exit = Side::None;
        };

        uint8_t get_from_tile() const; // green button and signal
        Tile::Corner get_from_corner() const;
        uint8_t get_to_tile() const; // next signal, same direction
        Tile::Corner get_to_corner() const;

        const std::vector<Step> &get_steps() const; // travel order
        State get_state() const;

    private:
        uint8_t from_tile_;
        Tile::Corner from_corner_;
        uint8_t to_tile_;
        Tile::Corner to_corner_;
        std::vector<Step> steps_;
        State state_;
    };

    // hardware layer: ESP32, emulator and tests each implement it.
    // Orders must return fast, results come back through Controller::on_*()
    class Hal
    {
    public:
        virtual ~Hal() = default;

        // temporary, until the TCO chains protocol exists
        virtual void set_tile_lights(uint8_t /* tile_ID */,
                                     uint16_t /* state */)
        {}

        // MOVE_PLUS or MOVE_MINUS
        virtual void move_switch(uint8_t /* port */, OrderType /* order */)
        {}

        // SET_POWER_LEVEL, sign = direction, 0 = off
        virtual void set_power_level(uint8_t /* port */, int16_t /* level */)
        {}

        virtual bool save_config(const char * /* json */, size_t /* len */)
        {
            return false;
        }

        // one web message, client -1 = everyone
        virtual void send(int /* client */, const char * /* text */,
                          size_t /* len */)
        {}

        virtual void log(LogLevel /* level */, const char * /* message */)
        {}
    };

    class Controller
    {
    public:
        static constexpr int ALL_CLIENTS = -1;

        Controller(Hal &hal);
        Controller(const Controller &) = delete;
        Controller &operator=(const Controller &) = delete;

        // default_board: used until the chains report one
        void begin(uint32_t now_ms, const char *config, size_t config_len,
                   const uint32_t *default_board, size_t default_count);
        void tick(uint32_t now_ms); // every 10 to 50 ms, now_ms may wrap

        // hardware to logic
        void on_board(const uint32_t *tiles, size_t count); // 0: default board
        void on_panel_button(uint8_t tile_ID, Tile::Corner c, bool pressed);
        void on_switch_status(uint8_t port, InfoType status);
        void on_zone_occupied(uint8_t port, bool occupied);
        void on_sensor(uint8_t port, uint8_t sensor_ID, bool train);
        void on_device_status(uint8_t port, DeviceType type, bool online);

        // web: get, cfg, btn, ping. A web "btn" goes to on_panel_button()
        void client_connected(int client); // sends tiles, lights and cfg
        void client_message(int client, const char *text, size_t len);
        void client_disconnected(int client); // releases its pressed buttons

        Board &get_board();
        const Board &get_board() const;
        const std::vector<Switch> &get_switches() const;
        const std::vector<Power> &get_powers() const;
        const std::vector<Route> &get_routes() const;

    private:
        Hal &hal_;
        Board board_;
        std::vector<uint32_t> default_board_;
        std::vector<Switch> switches_;
        std::vector<Power> powers_;
        std::vector<Route> routes_;
        uint32_t now_ms_;
    };

    /*

        fixed by the format, must match app.js

    */

    inline Switch::Position Switch::from_info(InfoType info)
    {
        switch (info)
        {
        case InfoType::PLUS:
            return Position::Straight;
        case InfoType::MINUS:
            return Position::Diverging;
        case InfoType::MOVING:
            return Position::Moving;
        case InfoType::ERROR:
            return Position::Error;
        default:
            return Position::Unknown;
        }
    }

} // namespace Tco
