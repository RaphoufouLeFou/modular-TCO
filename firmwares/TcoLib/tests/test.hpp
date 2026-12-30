#pragma once

#include "private.hpp"

#define MAX_MESSAGES 4

inline int fail_count = 0;
inline bool print_all = false;

inline bool is_printed()
{
    return print_all || fail_count <= MAX_MESSAGES;
}

#define CHECK(condition, ...) CHECK_TRACE(condition, (void)0, __VA_ARGS__)

#define CHECK_TRACE(condition, trace, ...)                                     \
    do                                                                         \
    {                                                                          \
        if (!(condition))                                                      \
        {                                                                      \
            fail_count++;                                                      \
            if (is_printed())                                                  \
            {                                                                  \
                printf("\n  FAIL %s:%d\n", __FILE__, __LINE__);                \
                printf("    check: %s\n", #condition);                         \
                printf("    ");                                                \
                printf(__VA_ARGS__);                                           \
                printf("\n");                                                  \
                trace;                                                         \
                fflush(stdout);                                                \
            }                                                                  \
        }                                                                      \
    } while (0)

inline const char *to_text(bool b)
{
    return b ? "true" : "false";
}

inline const char *to_text(Side s)
{
    static const char *names[] = { "North", "East", "South", "West", "None" };
    return (uint8_t)s < 5 ? names[(uint8_t)s] : "not a side";
}

inline const char *to_text(Tile::Type t)
{
    static const char *names[] = { "Blank",  "Line",          "Angle",
                                   "Switch", "Switch_Mirror", "Crossing" };
    return (int)t < 6 ? names[(int)t] : "not a type";
}

inline const char *to_text(Tile::Orientation o)
{
    static const char *names[] = { "North", "South", "East", "West" };
    return names[(int)o & 0x03];
}

inline const char *to_text(Tile::Light l)
{
    static const char *names[] = { "Off", "Red", "White", "Yellow" };
    return names[(int)l & 0x03];
}

inline const char *to_text(Switch::position p)
{
    static const char *names[] = { "PLUS", "MINUS", "MOVING", "ERROR",
                                   "UNKNOWN" };
    return (int)p < 5 ? names[(int)p] : "not a position";
}

inline const char *to_text(Signal::status s)
{
    static const char *names[] = { "OFF", "RED", "GREEN", "WARN" };
    return names[(int)s & 0x03];
}

inline const char *to_text(Signal::deviation d)
{
    static const char *names[] = { "OFF", "DEV30", "DEV60" };
    return (int)d < 3 ? names[(int)d] : "not a deviation";
}

inline const char *to_text(Button::Type t)
{
    static const char *names[] = { "None", "Green_Button", "Black_Button" };
    return (int)t < 3 ? names[(int)t] : "not a button";
}

struct Test
{
    const char *name;
    void (*run)();
    const char *code;
    const char *rule;
};

template <size_t N>
int run_tests(const Test (&tests)[N], int argc, char **argv,
              void (*reset)() = nullptr)
{
    const char *only = nullptr;
    for (int i = 1; i < argc; i++)
    {
        if (!strcmp(argv[i], "all"))
        {
            print_all = true;
        }
        else
        {
            only = argv[i];
        }
    }

    int bad = 0;
    int count = 0;
    std::string failed;
    for (const Test &t : tests)
    {
        if (only && strcmp(only, t.name))
        {
            continue;
        }
        count++;
        fail_count = 0;
        printf("[%s]\n  code: %s\n  rule: %s\n", t.name, t.code, t.rule);
        if (reset)
        {
            reset();
        }
        fflush(stdout);
        t.run();
        if (!fail_count)
        {
            printf("  ok\n\n");
            continue;
        }
        bad++;
        failed += std::string(" ") + t.name;
        if (!print_all && fail_count > MAX_MESSAGES)
        {
            printf("\n  ... and %d more, to see them: %s %s all\n",
                   fail_count - MAX_MESSAGES, argv[0], t.name);
        }
        printf("\n  FAILED, %d errors, look at %s\n\n", fail_count, t.code);
    }
    if (!count)
    {
        printf("no test named %s\n", only ? only : "");
        return 1;
    }
    if (count > 1)
    {
        printf("%d of %d tests passed\n", count - bad, count);
        if (bad)
        {
            printf("failed:%s\n", failed.c_str());
        }
    }
    return bad;
}
