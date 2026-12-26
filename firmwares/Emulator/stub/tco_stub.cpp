// stand-in for TcoLib/src, used by the emulator while the library is being
// written. Basic behaviour only: black buttons, switch and occupancy lights,
// web protocol. No joints, zones, warnings or routes
//
// every function is weak: a function defined in TcoLib/src replaces it

#include <cstdio>
#include <cstring>
#include <string>

#include "cJSON.h"
#include "tco/tco.hpp"

#define STUB [[gnu::weak]]

namespace Tco
{

// the stub keeps the config as text (single board in the emulator)
static std::string config_text =
    "{\"t\":\"cfg\",\"v\":2,\"tiles\":[],\"cuts\":[]}";

static uint8_t to_id(const cJSON *v)
{
    if (!cJSON_IsNumber(v) || v->valueint < 0 || v->valueint > 254)
    {
        return UINT8_ERROR;
    }
    return (uint8_t)v->valueint;
}

/* ------------------------------------------------------------------ AddOn */

AddOn::AddOn STUB(Type t, uint8_t id)
    : ID_(id)
    , type_(t)
    , direction_(Side::None)
    , aspect_(t == Type::Signal ? Aspect::Red : Aspect::Off)
{
}

AddOn::Type AddOn::get_type STUB() const
{
    return type_;
}

uint8_t AddOn::get_id STUB() const
{
    return ID_;
}

void AddOn::set_id STUB(uint8_t id)
{
    ID_ = id;
}

Side AddOn::get_direction STUB() const
{
    return direction_;
}

void AddOn::set_direction STUB(Side d)
{
    direction_ = d;
}

Aspect AddOn::get_aspect STUB() const
{
    return aspect_;
}

void AddOn::set_aspect STUB(Aspect a)
{
    aspect_ = a;
}

/* ----------------------------------------------------------------- Switch */

Switch::Switch STUB(uint8_t port, uint8_t tile_ID)
    : port_(port)
    , tile_ID_(tile_ID)
    , position_(Position::Unknown)
    , online_(false)
    , locked_(false)
{
}

uint8_t Switch::get_port STUB() const
{
    return port_;
}

uint8_t Switch::get_tile_id STUB() const
{
    return tile_ID_;
}

Switch::Position Switch::get_position STUB() const
{
    return position_;
}

void Switch::set_position STUB(Position p)
{
    position_ = p;
}

bool Switch::is_online STUB() const
{
    return online_;
}

void Switch::set_online STUB(bool online)
{
    online_ = online;
}

bool Switch::is_locked STUB() const
{
    return locked_;
}

void Switch::set_locked STUB(bool locked)
{
    locked_ = locked;
}

/* ------------------------------------------------------------------- Tile */

Tile::Tile STUB(uint32_t compressed)
    : ID_(UINT8_ERROR)
    , type_(Type::Blank)
    , orientation_(Orientation::North)
    , switch_port_(UINT8_ERROR)
    , zone_(UINT8_ERROR)
    , lights_{ Light::Off, Light::Off }
{
    set_from_compressed(compressed);
}

uint8_t Tile::get_id STUB() const
{
    return ID_;
}

Tile::Type Tile::get_type STUB() const
{
    return type_;
}

Pos Tile::get_pos STUB() const
{
    return pos_;
}

Tile::Orientation Tile::get_orientation STUB() const
{
    return orientation_;
}

bool Tile::is_switch STUB() const
{
    return type_ == Type::Switch || type_ == Type::Switch_Mirror;
}

AddOn &Tile::get_addon STUB(Corner c)
{
    return addons_[(uint8_t)c & 0x03];
}

const AddOn &Tile::get_addon STUB(Corner c) const
{
    return addons_[(uint8_t)c & 0x03];
}

uint8_t Tile::get_switch_port STUB() const
{
    return switch_port_;
}

void Tile::set_switch_port STUB(uint8_t port)
{
    switch_port_ = port;
}

uint8_t Tile::get_zone STUB() const
{
    return zone_;
}

void Tile::set_zone STUB(uint8_t zone)
{
    zone_ = zone;
}

std::vector<Detector> &Tile::get_detectors STUB()
{
    return detectors_;
}

const std::vector<Detector> &Tile::get_detectors STUB() const
{
    return detectors_;
}

Light Tile::get_light STUB(uint8_t i) const
{
    return lights_[i & 0x01];
}

void Tile::set_light STUB(uint8_t i, Light l)
{
    lights_[i & 0x01] = l;
}

/* ------------------------------------------------------------------ Power */

Power::Power STUB(uint8_t port)
    : port_(port)
    , level_(0)
    , occupied_(false)
    , online_(false)
{
}

uint8_t Power::get_port STUB() const
{
    return port_;
}

int16_t Power::get_level STUB() const
{
    return level_;
}

void Power::set_level STUB(int16_t level)
{
    level_ = level;
}

bool Power::is_occupied STUB() const
{
    return occupied_;
}

void Power::set_occupied STUB(bool occupied)
{
    occupied_ = occupied;
}

bool Power::is_online STUB() const
{
    return online_;
}

void Power::set_online STUB(bool online)
{
    online_ = online;
}

/* ------------------------------------------------------------------ Board */

static void apply_config(std::vector<Tile> &tiles)
{
    for (Tile &t : tiles)
    {
        for (uint8_t c = 0; c < 4; c++)
        {
            t.get_addon((Tile::Corner)c).set_id(UINT8_ERROR);
            t.get_addon((Tile::Corner)c).set_direction(Side::None);
        }
        t.set_switch_port(UINT8_ERROR);
        t.set_zone(UINT8_ERROR);
        t.get_detectors().clear();
    }

    cJSON *root = cJSON_Parse(config_text.c_str());
    if (!root)
    {
        return;
    }

    const cJSON *entry;
    cJSON_ArrayForEach(entry, cJSON_GetObjectItem(root, "tiles"))
    {
        const uint8_t id = to_id(cJSON_GetObjectItem(entry, "id"));
        Tile *t = nullptr;
        for (Tile &tile : tiles)
        {
            if (tile.get_id() == id)
            {
                t = &tile;
            }
        }
        if (!t)
        {
            continue;
        }

        const cJSON *a = cJSON_GetObjectItem(entry, "a");
        const cJSON *sd = cJSON_GetObjectItem(entry, "sd");
        for (uint8_t c = 0; c < 4; c++)
        {
            AddOn &addon = t->get_addon((Tile::Corner)c);
            addon.set_id(to_id(cJSON_GetArrayItem(a, c)));
            const uint8_t d = to_id(cJSON_GetArrayItem(sd, c));
            addon.set_direction(d < 4 ? (Side)d : Side::None);
        }

        t->set_switch_port(to_id(cJSON_GetObjectItem(entry, "sw")));
        t->set_zone(to_id(cJSON_GetObjectItem(entry, "z")));

        const cJSON *det;
        cJSON_ArrayForEach(det, cJSON_GetObjectItem(entry, "det"))
        {
            Detector d;
            const bool v1 = cJSON_GetArraySize(det) == 2; // [a, b]
            d.zone = v1 ? t->get_zone() : to_id(cJSON_GetArrayItem(det, 0));
            d.a = to_id(cJSON_GetArrayItem(det, v1 ? 0 : 1));
            d.b = to_id(cJSON_GetArrayItem(det, v1 ? 1 : 2));
            t->get_detectors().push_back(d);
        }
    }

    cJSON_Delete(root);
}

Board::Board STUB()
    : source_(Source::None)
{
}

void Board::set_from_compressed STUB(const uint32_t *tiles, size_t count, Source s)
{
    tiles_.clear();
    for (size_t i = 0; i < count; i++)
    {
        Tile t(tiles[i]);
        Tile *same = get_at(t.get_pos());
        if (same)
        {
            *same = t;
        }
        else
        {
            tiles_.push_back(t);
        }
    }
    source_ = s;
    apply_config(tiles_);
}

Board::Source Board::get_source STUB() const
{
    return source_;
}

std::vector<Tile> &Board::get_tiles STUB()
{
    return tiles_;
}

const std::vector<Tile> &Board::get_tiles STUB() const
{
    return tiles_;
}

Tile *Board::get_by_id STUB(uint8_t id)
{
    for (Tile &t : tiles_)
    {
        if (t.get_id() == id)
        {
            return &t;
        }
    }
    return nullptr;
}

Tile *Board::get_at STUB(Pos p)
{
    for (Tile &t : tiles_)
    {
        if (t.get_pos() == p)
        {
            return &t;
        }
    }
    return nullptr;
}

const std::vector<Joint> &Board::get_joints STUB() const
{
    return joints_;
}

const std::vector<Zone> &Board::get_zones STUB() const
{
    return zones_;
}

Zone *Board::get_zone_of STUB(uint8_t /* tile_ID */)
{
    return nullptr;
}

bool Board::load_config STUB(const char *json, size_t len, std::string *error)
{
    cJSON *root = cJSON_ParseWithLength(json, len);
    const bool ok = root && cJSON_IsArray(cJSON_GetObjectItem(root, "tiles"))
                    && cJSON_IsArray(cJSON_GetObjectItem(root, "cuts"));
    cJSON_Delete(root);
    if (!ok)
    {
        if (error)
        {
            *error = "Config invalide";
        }
        return false;
    }

    config_text.assign(json, len);
    apply_config(tiles_);
    return true;
}

std::string Board::get_config STUB() const
{
    return config_text;
}

bool Board::is_cut STUB(uint8_t /* a */, uint8_t /* b */) const
{
    return false;
}

void Board::set_cut STUB(uint8_t /* a */, uint8_t /* b */, bool /* cut */)
{
}

const std::vector<Warning> &Board::get_warnings STUB() const
{
    return warnings_;
}

/* ------------------------------------------------------------------ Route */

uint8_t Route::get_from_tile STUB() const
{
    return from_tile_;
}

Tile::Corner Route::get_from_corner STUB() const
{
    return from_corner_;
}

uint8_t Route::get_to_tile STUB() const
{
    return to_tile_;
}

Tile::Corner Route::get_to_corner STUB() const
{
    return to_corner_;
}

const std::vector<Route::Step> &Route::get_steps STUB() const
{
    return steps_;
}

Route::State Route::get_state STUB() const
{
    return state_;
}

/* ------------------------------------------------------------- Controller */

static Switch &find_switch(std::vector<Switch> &switches, uint8_t port)
{
    for (Switch &s : switches)
    {
        if (s.get_port() == port)
        {
            return s;
        }
    }
    switches.push_back(Switch(port));
    return switches.back();
}

static Power &find_power(std::vector<Power> &powers, uint8_t port)
{
    for (Power &p : powers)
    {
        if (p.get_port() == port)
        {
            return p;
        }
    }
    powers.push_back(Power(port));
    return powers.back();
}

static std::string lights_message(const std::vector<Tile> &tiles,
                                  const std::vector<uint8_t> *only)
{
    std::string m = only ? "{\"t\":\"lights\",\"d\":["
                         : "{\"t\":\"lights\",\"all\":1,\"d\":[";
    bool first = true;
    char b[24];
    for (const Tile &t : tiles)
    {
        if (only)
        {
            bool found = false;
            for (uint8_t id : *only)
            {
                found |= id == t.get_id();
            }
            if (!found)
            {
                continue;
            }
        }
        snprintf(b, sizeof(b), "%s[%u,%u]", first ? "" : ",",
                 (unsigned)t.get_id(), (unsigned)t.get_lights_state());
        m += b;
        first = false;
    }
    return m + "]}";
}

static std::string tiles_message(const std::vector<Tile> &tiles)
{
    std::string m = "{\"t\":\"tiles\",\"d\":[";
    char b[16];
    for (size_t i = 0; i < tiles.size(); i++)
    {
        snprintf(b, sizeof(b), "%s%lu", i ? "," : "",
                 (unsigned long)tiles[i].get_as_compressed());
        m += b;
    }
    return m + "]}";
}

static void send_text(Hal &hal, int client, const std::string &text)
{
    hal.send(client, text.data(), text.size());
}

static void send_msg(Hal &hal, int client, const char *text, bool error)
{
    cJSON *o = cJSON_CreateObject();
    cJSON_AddStringToObject(o, "t", "msg");
    cJSON_AddStringToObject(o, "m", text);
    if (error)
    {
        cJSON_AddNumberToObject(o, "err", 1);
    }
    char *s = cJSON_PrintUnformatted(o);
    cJSON_Delete(o);
    if (s)
    {
        hal.send(client, s, strlen(s));
        cJSON_free(s);
    }
    hal.log(error ? LogLevel::Warning : LogLevel::Info, text);
}

// track lights from occupancy and switch positions, signals stay red
static void update_lights(Hal &hal, Board &board, std::vector<Switch> &switches,
                          std::vector<Power> &powers, bool push_all)
{
    std::vector<uint8_t> changed;
    for (Tile &t : board.get_tiles())
    {
        const uint16_t before = t.get_lights_state();
        Light l1 = Light::Off;
        Light l2 = Light::Off;

        bool occupied = false;
        for (const Power &p : powers)
        {
            occupied |= p.get_port() == t.get_zone() && p.is_occupied();
        }

        if (t.get_type() != Tile::Type::Blank && occupied)
        {
            l1 = Light::Red;
            l2 = t.is_switch() ? Light::Red : Light::Off;
        }

        // the position lamp of a switch is yellow, above red
        if (t.is_switch() && t.get_switch_port() != UINT8_ERROR)
        {
            const Switch &s = find_switch(switches, t.get_switch_port());
            if (s.get_position() == Switch::Position::Straight)
            {
                l1 = Light::Yellow;
            }
            else if (s.get_position() == Switch::Position::Diverging)
            {
                l2 = Light::Yellow;
            }
        }

        t.set_light(0, l1);
        t.set_light(1, l2);

        if (push_all || t.get_lights_state() != before)
        {
            hal.set_tile_lights(t.get_id(), t.get_lights_state());
            changed.push_back(t.get_id());
        }
    }

    if (!changed.empty())
    {
        send_text(hal, Controller::ALL_CLIENTS,
                  lights_message(board.get_tiles(), push_all ? nullptr
                                                             : &changed));
    }
}

Controller::Controller STUB(Hal &hal)
    : hal_(hal)
    , now_ms_(0)
{
}

void Controller::begin STUB(uint32_t now_ms, const char *config, size_t config_len,
                       const uint32_t *default_board, size_t default_count)
{
    now_ms_ = now_ms;
    default_board_.assign(default_board, default_board + default_count);
    if (config && config_len)
    {
        board_.load_config(config, config_len);
    }
    board_.set_from_compressed(default_board_.data(), default_board_.size(),
                               Board::Source::Default);
    update_lights(hal_, board_, switches_, powers_, true);
    hal_.log(LogLevel::Info, "stub: begin");
}

void Controller::tick STUB(uint32_t now_ms)
{
    now_ms_ = now_ms;
}

void Controller::on_board STUB(const uint32_t *tiles, size_t count)
{
    if (count == 0)
    {
        board_.set_from_compressed(default_board_.data(),
                                   default_board_.size(),
                                   Board::Source::Default);
    }
    else
    {
        board_.set_from_compressed(tiles, count, Board::Source::Chains);
    }
    send_text(hal_, ALL_CLIENTS, tiles_message(board_.get_tiles()));
    update_lights(hal_, board_, switches_, powers_, true);
}

void Controller::on_panel_button STUB(uint8_t tile_ID, Tile::Corner c, bool pressed)
{
    Tile *t = board_.get_by_id(tile_ID);
    if (!pressed || !t)
    {
        return;
    }

    char text[96];
    const AddOn::Type type = t->get_addon(c).get_type();

    if (type == AddOn::Type::Green_Button)
    {
        send_msg(hal_, ALL_CLIENTS,
                 "Itinéraires : pas encore dans la bibliothèque", false);
        return;
    }
    if (type != AddOn::Type::Black_Button)
    {
        return;
    }

    const uint8_t port = t->get_switch_port();
    if (!t->is_switch() || port == UINT8_ERROR)
    {
        snprintf(text, sizeof(text), "Case %u : aiguillage sans port",
                 (unsigned)tile_ID);
        send_msg(hal_, ALL_CLIENTS, text, true);
        return;
    }

    Switch &s = find_switch(switches_, port);
    if (!s.is_online())
    {
        snprintf(text, sizeof(text), "Aiguillage %u hors ligne",
                 (unsigned)port);
        send_msg(hal_, ALL_CLIENTS, text, true);
    }
    else if (s.get_position() == Switch::Position::Straight)
    {
        hal_.move_switch(port, OrderType::MOVE_MINUS);
    }
    else if (s.get_position() == Switch::Position::Diverging)
    {
        hal_.move_switch(port, OrderType::MOVE_PLUS);
    }
    else
    {
        snprintf(text, sizeof(text), "Aiguillage %u pas prêt", (unsigned)port);
        send_msg(hal_, ALL_CLIENTS, text, true);
    }
}

void Controller::on_switch_status STUB(uint8_t port, InfoType status)
{
    find_switch(switches_, port).set_position(Switch::from_info(status));
    update_lights(hal_, board_, switches_, powers_, false);
}

void Controller::on_zone_occupied STUB(uint8_t port, bool occupied)
{
    find_power(powers_, port).set_occupied(occupied);
    update_lights(hal_, board_, switches_, powers_, false);
}

void Controller::on_sensor STUB(uint8_t port, uint8_t sensor_ID, bool train)
{
    for (Tile &t : board_.get_tiles())
    {
        for (Detector &d : t.get_detectors())
        {
            if (d.zone != port)
            {
                continue;
            }
            if (d.a == sensor_ID)
            {
                if (train && d.b_active)
                {
                    d.direction = -1;
                }
                d.a_active = train;
            }
            else if (d.b == sensor_ID)
            {
                if (train && d.a_active)
                {
                    d.direction = 1;
                }
                d.b_active = train;
            }
        }
    }
}

void Controller::on_device_status STUB(uint8_t port, DeviceType type, bool online)
{
    if (type == DeviceType::SWITCH)
    {
        Switch &s = find_switch(switches_, port);
        s.set_online(online);
        if (!online)
        {
            s.set_position(Switch::Position::Unknown);
        }
    }
    else if (type == DeviceType::POWER)
    {
        find_power(powers_, port).set_online(online);
    }
    update_lights(hal_, board_, switches_, powers_, false);
}

void Controller::client_connected STUB(int client)
{
    send_text(hal_, client, tiles_message(board_.get_tiles()));
    send_text(hal_, client, lights_message(board_.get_tiles(), nullptr));
    send_text(hal_, client, board_.get_config());
}

void Controller::client_message STUB(int client, const char *text, size_t len)
{
    cJSON *root = cJSON_ParseWithLength(text, len);
    if (!root)
    {
        send_msg(hal_, client, "JSON invalide", true);
        return;
    }

    const cJSON *t = cJSON_GetObjectItem(root, "t");
    const char *type = cJSON_IsString(t) ? t->valuestring : "";

    if (strcmp(type, "ping") == 0)
    {
        send_text(hal_, client, "{\"t\":\"pong\"}");
    }
    else if (strcmp(type, "get") == 0)
    {
        client_connected(client);
    }
    else if (strcmp(type, "cfg") == 0)
    {
        std::string error;
        if (board_.load_config(text, len, &error))
        {
            hal_.save_config(text, len);
            hal_.send(ALL_CLIENTS, text, len);
            update_lights(hal_, board_, switches_, powers_, false);
        }
        else
        {
            send_msg(hal_, client, error.c_str(), true);
        }
    }
    else if (strcmp(type, "btn") == 0)
    {
        const cJSON *tile = cJSON_GetObjectItem(root, "tile");
        const cJSON *c = cJSON_GetObjectItem(root, "c");
        const cJSON *p = cJSON_GetObjectItem(root, "p");
        if (cJSON_IsNumber(tile) && cJSON_IsNumber(c))
        {
            on_panel_button(to_id(tile), (Tile::Corner)(c->valueint & 0x03),
                            cJSON_IsNumber(p) && p->valueint);
        }
    }

    cJSON_Delete(root);
}

void Controller::client_disconnected STUB(int /* client */)
{
}

Board &Controller::get_board STUB()
{
    return board_;
}

const Board &Controller::get_board STUB() const
{
    return board_;
}

const std::vector<Switch> &Controller::get_switches STUB() const
{
    return switches_;
}

const std::vector<Power> &Controller::get_powers STUB() const
{
    return powers_;
}

const std::vector<Route> &Controller::get_routes STUB() const
{
    return routes_;
}

} // namespace Tco
