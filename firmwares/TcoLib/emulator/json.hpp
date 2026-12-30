#pragma once

#include <cstdlib>
#include <cstring>
#include <string>
#include <utility>
#include <vector>

class Json
{
public:
    static Json parse(const char *text)
    {
        return read(text);
    }

    const std::vector<Json> &get_items() const
    {
        return items_;
    }
    bool is_list() const
    {
        return is_list_;
    }

    int get_int(int error = -1) const
    {
        return is_number_ ? number_ : error;
    }
    const Json &get(const char *key) const
    {
        for (size_t i = 0; i < keys_.size(); i++)
        {
            if (keys_[i] == key)
            {
                return items_[i];
            }
        }
        return get_none();
    }
    const Json &operator[](int i) const
    {
        return i >= 0 && (size_t)i < items_.size() ? items_[i] : get_none();
    }

private:
    static const Json &get_none()
    {
        static const Json none;
        return none;
    }

    static void skip(const char *&c)
    {
        while (*c == ' ' || *c == ',' || *c == ':' || *c == '\n')
        {
            c++;
        }
    }

    static std::string read_text(const char *&c)
    {
        std::string res;
        for (c++; *c && *c != '"'; c++)
        {
            res += *c;
        }
        if (*c)
        {
            c++;
        }
        return res;
    }

    static Json read(const char *&c)
    {
        Json res;
        skip(c);
        if (*c == '[' || *c == '{')
        {
            const char end = *c == '[' ? ']' : '}';
            res.is_list_ = end == ']';
            c++;
            for (skip(c); *c && *c != end; skip(c))
            {
                if (!res.is_list_)
                {
                    res.keys_.push_back(read_text(c));
                }
                res.items_.push_back(read(c));
            }
            if (*c)
            {
                c++;
            }
        }
        else if (*c == '"')
        {
            read_text(c);
        }
        else
        {
            char *end = nullptr;
            res.number_ = (int)strtol(c, &end, 10);
            res.is_number_ = end != c;
            for (c = end; *c && !strchr(",]}", *c); c++)
            {
            }
        }
        return res;
    }

    bool is_list_ = false;
    bool is_number_ = false;
    int number_ = 0;
    std::vector<std::string> keys_;
    std::vector<Json> items_;
};
