#include "server.hpp"

#include <cinttypes>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <mutex>
#include <new>
#include <string>
#include <sys/stat.h>
#include <vector>

#include "cJSON.h"
#include "config.h"
#include "esp_http_server.h"
#include "esp_log.h"
#include "esp_spiffs.h"
#include "esp_vfs.h"
#include "esp_wifi.h"
#include "nvs.h"
#include "nvs_flash.h"

#if !CONFIG_HTTPD_WS_SUPPORT
#    error                                                                     \
        "Activer CONFIG_HTTPD_WS_SUPPORT : menuconfig > Component config > HTTP Server > WebSocket server support"
#endif

static const char *TAG = "WIFI";

#define MIN(a, b) (((a) < (b)) ? (a) : (b))

static constexpr size_t WS_MAX_RX = 16 * 1024; // taille max d'un message reçu
static constexpr const char *NVS_NS = "tco";
static constexpr const char *NVS_KEY = "cfg";
static constexpr const char *DEFAULT_CFG =
    "{\"t\":\"cfg\",\"v\":1,\"tiles\":[],\"cuts\":[]}";

struct file_server_data
{
    /* Base path of file storage */
    char base_path[ESP_VFS_PATH_MAX + 1];

    /* Scratch buffer for temporary storage during file transfer */
    char scratch[SCRATCH_BUFSIZE];
};

httpd_handle_t server = NULL;
static struct file_server_data *server_data = NULL;
static size_t s_max_clients = 7;

/* ---- État partagé avec l'application (protégé par s_mtx) ---- */
static std::mutex s_mtx;
static std::vector<uint32_t> s_tiles;
static uint16_t s_light[256] = {};
static uint8_t s_dirty[32] = {}; // bitset : feux modifiés pas encore envoyés
static bool s_flush_queued = false;
static std::string s_cfg;
static Server::ConfigHandler s_on_config;
static Server::MessageHandler s_on_message;
static Server::ButtonHandler s_on_button;

/* ========================================================== Fichiers */

static bool has_ext(const char *filename, const char *ext)
{
    size_t n = strlen(filename), e = strlen(ext);
    return n >= e && strcasecmp(filename + n - e, ext) == 0;
}

/* Handler to redirect incoming GET request for /index.html to /
 * This can be overridden by uploading file with same name */
static esp_err_t index_html_get_handler(httpd_req_t *req)
{
    httpd_resp_set_status(req, "307 Temporary Redirect");
    httpd_resp_set_hdr(req, "Location", "/");
    httpd_resp_send(req, NULL, 0); // Response body can be empty
    return ESP_OK;
}

static esp_err_t set_content_type_from_file(httpd_req_t *req,
                                            const char *filename)
{
    if (has_ext(filename, ".html"))
        return httpd_resp_set_type(req, "text/html");
    if (has_ext(filename, ".css"))
        return httpd_resp_set_type(req, "text/css");
    if (has_ext(filename, ".js"))
        return httpd_resp_set_type(req, "application/javascript");
    if (has_ext(filename, ".svg"))
        return httpd_resp_set_type(req, "image/svg+xml");
    if (has_ext(filename, ".json"))
        return httpd_resp_set_type(req, "application/json");
    if (has_ext(filename, ".png"))
        return httpd_resp_set_type(req, "image/png");
    if (has_ext(filename, ".jpeg") || has_ext(filename, ".jpg"))
        return httpd_resp_set_type(req, "image/jpeg");
    if (has_ext(filename, ".ico"))
        return httpd_resp_set_type(req, "image/x-icon");
    if (has_ext(filename, ".pdf"))
        return httpd_resp_set_type(req, "application/pdf");
    return httpd_resp_set_type(req, "text/plain");
}

static const char *get_path_from_uri(char *dest, const char *base_path,
                                     const char *uri, size_t destsize)
{
    const size_t base_pathlen = strlen(base_path);
    size_t pathlen = strlen(uri);

    const char *quest = strchr(uri, '?');
    if (quest)
    {
        pathlen = MIN(pathlen, (size_t)(quest - uri));
    }
    const char *hash = strchr(uri, '#');
    if (hash)
    {
        pathlen = MIN(pathlen, (size_t)(hash - uri));
    }

    if (base_pathlen + pathlen + 1 > destsize)
    {
        /* Full path string won't fit into destination buffer */
        return NULL;
    }

    /* Construct full path (base + path) */
    strcpy(dest, base_path);
    strlcpy(dest + base_pathlen, uri, pathlen + 1);

    /* Return pointer to path, skipping the base */
    return dest + base_pathlen;
}

esp_err_t uri_get_handler(httpd_req_t *req)
{
    char filepath[FILE_PATH_MAX];
    char gzpath[FILE_PATH_MAX + 3];
    FILE *fd = NULL;

    struct stat file_stat;

    const char *filename = get_path_from_uri(
        filepath, ((struct file_server_data *)req->user_ctx)->base_path,
        req->uri, sizeof(filepath));
    if (!filename)
    {
        ESP_LOGE(TAG, "Filename is too long");
        /* Respond with 500 Internal Server Error */
        httpd_resp_send_err(req, HTTPD_500_INTERNAL_SERVER_ERROR,
                            "Filename too long");
        return ESP_FAIL;
    }

    if (filepath[strlen(filepath) - 1] == '/')
    {
        strlcat(filepath, "index.html", sizeof(filepath));
    }

    /* Version compressée « fichier.gz » servie en priorité si elle existe */
    snprintf(gzpath, sizeof(gzpath), "%s.gz", filepath);
    const bool gz = stat(gzpath, &file_stat) == 0;

    if (!gz && stat(filepath, &file_stat) == -1)
    {
        /* If file not present on SPIFFS check if URI
         * corresponds to one of the hardcoded paths */
        if (strcmp(filename, "/index.html") == 0)
        {
            return index_html_get_handler(req);
        }
        ESP_LOGE(TAG, "Failed to stat file : %s", filepath);
        /* Respond with 404 Not Found */
        httpd_resp_send_err(req, HTTPD_404_NOT_FOUND, "File does not exist");
        return ESP_FAIL;
    }

    fd = fopen(gz ? gzpath : filepath, "r");
    if (!fd)
    {
        ESP_LOGE(TAG, "Failed to read existing file : %s", filepath);
        /* Respond with 500 Internal Server Error */
        httpd_resp_send_err(req, HTTPD_500_INTERNAL_SERVER_ERROR,
                            "Failed to read existing file");
        return ESP_FAIL;
    }

    ESP_LOGI(TAG, "Sending file : %s%s (%ld bytes)...", filename,
             gz ? ".gz" : "", (long)file_stat.st_size);

    set_content_type_from_file(req, filename);
    if (gz)
    {
        httpd_resp_set_hdr(req, "Content-Encoding", "gzip");
    }
    if (has_ext(filename, ".svg"))
    {
        httpd_resp_set_hdr(req, "Cache-Control", "max-age=3600");
    }

    /* Retrieve the pointer to scratch buffer for temporary storage */
    char *chunk = ((struct file_server_data *)req->user_ctx)->scratch;
    size_t chunksize;
    do
    {
        /* Read file in chunks into the scratch buffer */
        chunksize = fread(chunk, 1, SCRATCH_BUFSIZE, fd);

        if (chunksize > 0)
        {
            /* Send the buffer contents as HTTP response chunk */
            if (httpd_resp_send_chunk(req, chunk, chunksize) != ESP_OK)
            {
                fclose(fd);
                ESP_LOGE(TAG, "File sending failed!");
                /* Abort sending file */
                httpd_resp_sendstr_chunk(req, NULL);
                /* Respond with 500 Internal Server Error */
                httpd_resp_send_err(req, HTTPD_500_INTERNAL_SERVER_ERROR,
                                    "Failed to send file");
                return ESP_FAIL;
            }
        }

        /* Keep looping till the whole file is sent */
    } while (chunksize != 0);

    /* Close file after sending complete */
    fclose(fd);
    ESP_LOGI(TAG, "File sending complete");

    return ESP_OK;
}

/* ========================================================== Config (NVS) */
/* La config est en NVS et pas en SPIFFS : elle survit à un ré-envoi de l'image
   SPIFFS (fichiers du site). */

static std::string cfg_load()
{
    std::string out;
    nvs_handle_t h;
    if (nvs_open(NVS_NS, NVS_READONLY, &h) == ESP_OK)
    {
        size_t len = 0;
        if (nvs_get_blob(h, NVS_KEY, nullptr, &len) == ESP_OK && len > 0)
        {
            out.resize(len);
            if (nvs_get_blob(h, NVS_KEY, &out[0], &len) == ESP_OK)
                out.resize(len);
            else
                out.clear();
        }
        nvs_close(h);
    }
    return out.empty() ? std::string(DEFAULT_CFG) : out;
}

static esp_err_t cfg_save(const char *json, size_t len)
{
    nvs_handle_t h;
    esp_err_t err = nvs_open(NVS_NS, NVS_READWRITE, &h);
    if (err != ESP_OK)
        return err;
    err = nvs_set_blob(h, NVS_KEY, json, len);
    if (err == ESP_OK)
        err = nvs_commit(h);
    nvs_close(h);
    return err;
}

/* ========================================================== WebSocket : envoi
 */

/* À appeler uniquement depuis la tâche du serveur HTTP. fd < 0 = tous. */
static void ws_send_now(int fd, const char *data, size_t len)
{
    if (!server)
        return;
    httpd_ws_frame_t f = {};
    f.type = HTTPD_WS_TYPE_TEXT;
    f.payload = (uint8_t *)data;
    f.len = len;
    if (fd >= 0)
    {
        httpd_ws_send_frame_async(server, fd, &f);
        return;
    }
    int fds[CONFIG_LWIP_MAX_SOCKETS];
    size_t n = MIN(s_max_clients, (size_t)CONFIG_LWIP_MAX_SOCKETS);
    if (httpd_get_client_list(server, &n, fds) != ESP_OK)
        return;
    for (size_t i = 0; i < n; i++)
    {
        if (httpd_ws_get_fd_info(server, fds[i]) == HTTPD_WS_CLIENT_WEBSOCKET)
            httpd_ws_send_frame_async(server, fds[i], &f);
    }
}

struct WsJob
{
    int fd;
    std::string text;
};

static void ws_job(void *arg)
{
    WsJob *job = static_cast<WsJob *>(arg);
    ws_send_now(job->fd, job->text.data(), job->text.size());
    delete job;
}

/* Depuis n'importe quelle tâche : l'envoi est confié à la tâche HTTP. */
bool Server::send(const std::string &json, int fd)
{
    if (!server)
        return false;
    WsJob *job = new (std::nothrow) WsJob{ fd, json };
    if (!job)
        return false;
    if (httpd_queue_work(server, ws_job, job) != ESP_OK)
    {
        delete job;
        return false;
    }
    return true;
}

static std::string tiles_msg_locked()
{
    std::string m = "{\"t\":\"tiles\",\"d\":[";
    char b[16];
    for (size_t i = 0; i < s_tiles.size(); i++)
    {
        snprintf(b, sizeof(b), "%s%" PRIu32, i ? "," : "", s_tiles[i]);
        m += b;
    }
    m += "]}";
    return m;
}

static void append_light(std::string &m, bool &first, unsigned id)
{
    char b[24];
    snprintf(b, sizeof(b), "%s[%u,%u]", first ? "" : ",", id,
             (unsigned)s_light[id]);
    m += b;
    first = false;
}

static std::string all_lights_msg_locked()
{
    std::string m = "{\"t\":\"lights\",\"all\":1,\"d\":[";
    bool first = true;
    for (uint32_t w : s_tiles)
        append_light(m, first, w >> 24);
    m += "]}";
    return m;
}

/* Tâche HTTP : envoie en un message tous les feux modifiés depuis le dernier
 * envoi. */
static void flush_lights(void *)
{
    std::string m;
    {
        std::lock_guard<std::mutex> lk(s_mtx);
        s_flush_queued = false;
        m = "{\"t\":\"lights\",\"d\":[";
        bool first = true;
        for (unsigned id = 0; id < 256; id++)
            if (s_dirty[id >> 3] & (1u << (id & 7)))
                append_light(m, first, id);
        memset(s_dirty, 0, sizeof(s_dirty));
        if (first)
            return;
        m += "]}";
    }
    ws_send_now(-1, m.data(), m.size());
}

void Server::publishTiles(const uint32_t *tiles, size_t count)
{
    std::string m;
    {
        std::lock_guard<std::mutex> lk(s_mtx);
        s_tiles.assign(tiles, tiles + count);
        m = tiles_msg_locked();
    }
    send(m);
}

void Server::setLight(uint8_t tileId, uint16_t state)
{
    std::lock_guard<std::mutex> lk(s_mtx);
    if (s_light[tileId] == state)
        return;
    s_light[tileId] = state;
    s_dirty[tileId >> 3] |= 1u << (tileId & 7);
    if (!s_flush_queued && server)
        s_flush_queued =
            httpd_queue_work(server, flush_lights, nullptr) == ESP_OK;
}

void Server::notify(const char *text, bool error)
{
    cJSON *o = cJSON_CreateObject();
    if (!o)
        return;
    cJSON_AddStringToObject(o, "t", "msg");
    cJSON_AddStringToObject(o, "m", text);
    if (error)
        cJSON_AddNumberToObject(o, "err", 1);
    char *s = cJSON_PrintUnformatted(o);
    cJSON_Delete(o);
    if (!s)
        return;
    send(s);
    cJSON_free(s);
}

void Server::onConfig(ConfigHandler handler)
{
    std::string copy;
    {
        std::lock_guard<std::mutex> lk(s_mtx);
        s_on_config = handler;
        copy = s_cfg;
    }
    if (handler && !copy.empty())
        handler(copy.data(), copy.size());
}

void Server::onButton(ButtonHandler handler)
{
    std::lock_guard<std::mutex> lk(s_mtx);
    s_on_button = handler;
}

void Server::onMessage(MessageHandler handler)
{
    std::lock_guard<std::mutex> lk(s_mtx);
    s_on_message = handler;
}

std::string Server::config()
{
    std::lock_guard<std::mutex> lk(s_mtx);
    return s_cfg;
}

/* ========================================================== WebSocket :
 * réception */

static void ws_error(int fd, const char *text)
{
    std::string m = std::string("{\"t\":\"msg\",\"err\":1,\"m\":\"") + text
        + "\"}"; // texte sans guillemets
    ws_send_now(fd, m.data(), m.size());
}

static void handle_text(int fd, const char *txt, size_t len)
{
    cJSON *root = cJSON_ParseWithLength(txt, len);
    if (!root)
    {
        ws_error(fd, "JSON invalide");
        return;
    }
    const cJSON *jt = cJSON_GetObjectItemCaseSensitive(root, "t");
    const char *type = cJSON_IsString(jt) ? jt->valuestring : "";

    if (strcmp(type, "ping") == 0)
    {
        static const char pong[] = "{\"t\":\"pong\"}";
        ws_send_now(fd, pong, sizeof(pong) - 1);
    }
    else if (strcmp(type, "get") == 0)
    {
        std::string tiles, lights, cfg;
        {
            std::lock_guard<std::mutex> lk(s_mtx);
            tiles = tiles_msg_locked();
            lights = all_lights_msg_locked();
            cfg = s_cfg;
        }
        ws_send_now(fd, tiles.data(), tiles.size());
        ws_send_now(fd, lights.data(), lights.size());
        ws_send_now(fd, cfg.data(), cfg.size());
    }
    else if (strcmp(type, "cfg") == 0)
    {
        if (!cJSON_IsArray(cJSON_GetObjectItemCaseSensitive(root, "tiles"))
            || !cJSON_IsArray(cJSON_GetObjectItemCaseSensitive(root, "cuts")))
        {
            ws_error(fd, "Config invalide");
        }
        else if (cfg_save(txt, len) != ESP_OK)
        {
            ESP_LOGE(TAG, "Sauvegarde config impossible (NVS)");
            ws_error(fd, "Config non enregistree (NVS plein ?)");
            std::string cur =
                Server::config(); // le client revient à la version stockée
            ws_send_now(fd, cur.data(), cur.size());
        }
        else
        {
            Server::ConfigHandler cb;
            {
                std::lock_guard<std::mutex> lk(s_mtx);
                s_cfg.assign(txt, len);
                cb = s_on_config;
            }
            ws_send_now(-1, txt,
                        len); // confirmation + synchro des autres clients
            if (cb)
                cb(txt, len);
        }
    }
    else if (strcmp(type, "btn") == 0)
    {
        const cJSON *tile = cJSON_GetObjectItemCaseSensitive(root, "tile");
        const cJSON *c = cJSON_GetObjectItemCaseSensitive(root, "c");
        const cJSON *id = cJSON_GetObjectItemCaseSensitive(root, "id");
        const cJSON *p = cJSON_GetObjectItemCaseSensitive(root, "p");
        Server::ButtonHandler cb;
        {
            std::lock_guard<std::mutex> lk(s_mtx);
            cb = s_on_button;
        }
        if (cb && cJSON_IsNumber(tile) && cJSON_IsNumber(c)
            && tile->valueint >= 0 && tile->valueint <= 255 && c->valueint >= 0
            && c->valueint <= 3)
        {
            cb((uint8_t)tile->valueint, (uint8_t)c->valueint,
               cJSON_IsNumber(id) ? (int16_t)id->valueint : (int16_t)-1,
               cJSON_IsNumber(p) && p->valueint != 0);
        }
    }
    else
    {
        Server::MessageHandler cb;
        {
            std::lock_guard<std::mutex> lk(s_mtx);
            cb = s_on_message;
        }
        if (cb)
            cb(fd, type, root);
    }
    cJSON_Delete(root);
}

static esp_err_t ws_handler(httpd_req_t *req)
{
    if (req->method == HTTP_GET)
    {
        ESP_LOGI(TAG, "WebSocket ouvert (fd %d)", httpd_req_to_sockfd(req));
        return ESP_OK;
    }

    httpd_ws_frame_t frame = {};
    esp_err_t ret = httpd_ws_recv_frame(req, &frame, 0); // longueur seulement
    if (ret != ESP_OK)
        return ret;
    if (frame.len == 0)
        return ESP_OK;
    if (frame.len > WS_MAX_RX)
    {
        ESP_LOGW(TAG, "Message WebSocket trop long (%u)", (unsigned)frame.len);
        return ESP_FAIL; // ferme la connexion
    }

    char *buf = (char *)malloc(frame.len + 1);
    if (!buf)
        return ESP_ERR_NO_MEM;
    frame.payload = (uint8_t *)buf;
    ret = httpd_ws_recv_frame(req, &frame, frame.len);
    if (ret == ESP_OK && frame.type == HTTPD_WS_TYPE_TEXT)
    {
        buf[frame.len] = '\0';
        handle_text(httpd_req_to_sockfd(req), buf, frame.len);
    }
    free(buf);
    return ret;
}

/* ========================================================== Démarrage */

httpd_uri_t uri_get = { .uri = "/",
                        .method = HTTP_GET,
                        .handler = uri_get_handler,
                        .user_ctx = NULL,
                        .is_websocket = false,
                        .handle_ws_control_frames = false,
                        .supported_subprotocol = NULL };

httpd_uri_t uri_ws = { .uri = "/ws",
                       .method = HTTP_GET,
                       .handler = ws_handler,
                       .user_ctx = NULL,
                       .is_websocket = true,
                       .handle_ws_control_frames = false,
                       .supported_subprotocol = NULL };

void wifi_event_handler(void *arg, esp_event_base_t event_base,
                        int32_t event_id, void *event_data)
{
    printf("Event nr: %ld!\n", (long)event_id);
}

void wifi_init_softap()
{
    esp_netif_init();
    esp_event_loop_create_default();
    esp_netif_create_default_wifi_ap();

    wifi_init_config_t cfg =
        WIFI_INIT_CONFIG_DEFAULT(); // always start with this

    esp_wifi_init(&cfg);

    esp_event_handler_instance_register(WIFI_EVENT, ESP_EVENT_ANY_ID,
                                        &wifi_event_handler, NULL, NULL);

    wifi_config_t wifi_config = {};

    strlcpy((char *)wifi_config.ap.ssid, ESP_WIFI_SSID,
            sizeof(wifi_config.ap.ssid));
    strlcpy((char *)wifi_config.ap.password, ESP_WIFI_PASS,
            sizeof(wifi_config.ap.password));
    wifi_config.ap.ssid_len = (uint8_t)strlen(ESP_WIFI_SSID);
    wifi_config.ap.channel = ESP_WIFI_CHANNEL;
    wifi_config.ap.authmode = WIFI_AUTH_WPA2_PSK;
    wifi_config.ap.max_connection = MAX_STA_CONN;

    esp_wifi_set_mode(WIFI_MODE_AP);
    esp_wifi_set_config(WIFI_IF_AP, &wifi_config);
    esp_wifi_start();

    ESP_LOGI(TAG, "wifi_init_softap finished. SSID:%s password:%s channel:%d",
             ESP_WIFI_SSID, ESP_WIFI_PASS, ESP_WIFI_CHANNEL);
}

void Server::start_server()
{
    /* NVS : nécessaire au Wi-Fi et à la config (sans effet si déjà initialisé)
     */
    esp_err_t err = nvs_flash_init();
    if (err == ESP_ERR_NVS_NO_FREE_PAGES
        || err == ESP_ERR_NVS_NEW_VERSION_FOUND)
    {
        nvs_flash_erase();
        err = nvs_flash_init();
    }
    if (err != ESP_OK)
        ESP_LOGE(TAG, "nvs_flash_init : %s", esp_err_to_name(err));

    {
        std::string stored = cfg_load();
        Server::ConfigHandler cb;
        {
            std::lock_guard<std::mutex> lk(s_mtx);
            s_cfg = stored;
            cb = s_on_config;
        }
        if (cb)
            cb(stored.data(), stored.size());
    }

    wifi_init_softap();

    server_data =
        (struct file_server_data *)calloc(1, sizeof(struct file_server_data));
    if (!server_data)
    {
        ESP_LOGE(TAG, "Failed to allocate server data");
        return;
    }
    strlcpy(server_data->base_path, "/spiffs", sizeof(server_data->base_path));

    httpd_config_t config = HTTPD_DEFAULT_CONFIG();
    config.uri_match_fn = httpd_uri_match_wildcard;
    config.lru_purge_enable =
        true; // libère le plus ancien socket si tout est pris
    s_max_clients = config.max_open_sockets;

    if (httpd_start(&server, &config) == ESP_OK)
    {
        // /ws AVANT le joker "/*" : le premier gestionnaire qui correspond
        // gagne
        httpd_register_uri_handler(server, &uri_ws);

        uri_get.uri = "/*";
        uri_get.user_ctx = server_data;
        httpd_register_uri_handler(server, &uri_get);
    }
}
