#include <cstddef>
#include <cstdlib>

extern "C" __attribute__((weak)) void *__cxa_allocate_exception(size_t)
{
    abort();
}

extern "C" __attribute__((weak)) void __cxa_throw(void *, void *,
                                                  void (*)(void *))
{
    abort();
}
