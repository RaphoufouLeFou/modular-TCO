#pragma once

#include <stddef.h>
#include <stdint.h>
#include <string.h>

static constexpr uint8_t PACKET_SYNC = 0xAA;

enum class DeviceType : uint8_t
{
    NONE = 0,
    SWITCH,
    POWER,
    TCO,
};

enum Light : uint32_t
{
    NONE = 0,
    RED = 0x00800000,
    GREEN = 0x00400000,
    WARN = 0x00080000,
    WHITE = 0x00100000,
    DEV30 = 0x00200000,
    DEV60 = 0x00200000,
    ID = 0x00040000,
};

enum class PacketType : uint8_t
{
    DISCOVERY = 0,
    ASSIGNMENT,
    HEARTBEAT,
    ORDER,
    FETCH,
    BOARD,

    IDENTIFICATION,
    STATUS,
    INFO,
};

enum class OrderType : uint8_t
{
    MOVE_PLUS = 0,
    MOVE_MINUS,

    SET_MOTOR_BOUNDS,
    SET_MOTOR_SPEED,
    SET_LIGHT_BRIGHTNESS,
    CHANGE_LIGHT,
    SET_POWER_LEVEL
};

enum class FetchType : uint8_t
{
    RAIL_SWITCH_STATUS = 0,

    POWER_DETECTOR,
    INFARED_DETECTOR,
};

enum class InfoType : uint8_t
{
    PLUS = 0,
    MINUS,
    MOVING,
    HAVE_TRAIN,
    NO_TRAIN,
    ERROR,
};

enum class StatusType : uint8_t
{
    IDLE = 0,
    OK,
    ERROR,
    CHECKSUM_ERROR,
    INVALID_ERROR,
    UNKNOWN_COMMAND_ERROR,
};

struct PacketHeader
{
    PacketType type = PacketType::HEARTBEAT;

    uint8_t size = 0;

    uint8_t ID = 0;

    uint8_t checksum = 0;

} __attribute__((__packed__));

struct DiscoveryPacket
{
    static constexpr PacketType Type = PacketType::DISCOVERY;

} __attribute__((__packed__));

struct AssignmentPacket
{
    static constexpr PacketType Type = PacketType::ASSIGNMENT;

    uint32_t UUID;

    uint8_t NewModuleID = 0;

} __attribute__((__packed__));

struct HeartBeatPacket
{
    static constexpr PacketType Type = PacketType::HEARTBEAT;

} __attribute__((__packed__));

struct OrderPacket
{
    static constexpr PacketType Type = PacketType::ORDER;

    OrderType Order;

    uint32_t OrderValue;

} __attribute__((__packed__));

struct FetchPacket
{
    static constexpr PacketType Type = PacketType::FETCH;

    FetchType Fetch;

    uint8_t Value;

} __attribute__((__packed__));

struct BoardPacket
{
    static constexpr PacketType Type = PacketType::BOARD;

} __attribute__((__packed__));

struct IdentificationPacket
{
    static constexpr PacketType Type = PacketType::IDENTIFICATION;

    uint32_t UUID;
    DeviceType type;

} __attribute__((__packed__));

struct StatusPacket
{
    static constexpr PacketType Type = PacketType::STATUS;

    StatusType Status;

} __attribute__((__packed__));

struct InfoPacket
{
    static constexpr PacketType Type = PacketType::INFO;

    InfoType Value;

    uint32_t InfoValue;

} __attribute__((__packed__));

namespace Packet
{
    inline uint8_t Crc8(const uint8_t *data, uint16_t len, uint8_t crc = 0)
    {
        while (len--)
        {
            crc ^= *data++;
            for (uint8_t i = 0; i < 8; ++i)
                crc = (crc & 0x80) ? static_cast<uint8_t>((crc << 1) ^ 0x07)
                                   : static_cast<uint8_t>(crc << 1);
        }
        return crc;
    }

}
