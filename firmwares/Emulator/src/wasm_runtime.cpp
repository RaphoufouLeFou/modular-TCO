// the wasm32-wasi libc++ still references the exception runtime. Like on
// the ESP32 (exceptions disabled), a throw just aborts

#include <cstddef>
#include <cstdlib>

extern "C" void *__cxa_allocate_exception(size_t)
{
    abort();
}

extern "C" void __cxa_throw(void *, void *, void (*)(void *))
{
    abort();
}
