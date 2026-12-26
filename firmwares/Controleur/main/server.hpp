#pragma once

#include <cstddef>
#include <cstdint>
#include <functional>
#include <string>

struct cJSON;

/*
 *  Serveur web + tunnel WebSocket (/ws) vers l'interface TCO.
 *  Protocole : voir README.md.
 *
 *  Exemple :
 *      Server::onConfig([](const char *json, size_t len) { g_cfg.parse(json,
 * len); }); Server::start_server(); Server::publishTiles(words, count); //
 * disposition Server::setLight(12, Server::tileState(Server::Light::Red)); //
 * un feu
 */

class Server
{
public:
    enum class Light : uint8_t
    {
        Off,
        Red,
        White,
        Yellow
    };
    enum class Aspect : uint8_t
    {
        Off,
        Red,
        Green,
        Both
    }; // signal (add-on)

    /* État d'une case : 2 feux de voie + aspect des signaux de chaque coin
       (coins dans le même ordre que le mot 32 bits : haut droit, haut gauche,
       bas droit, bas gauche). Pour un aiguillage : l1 = voie directe, l2 =
       déviée. Yellow est réservé aux aiguillages : il indique la direction
       actuelle (l'interface la déduit des feux, aucun état d'aiguillage séparé
       n'est envoyé). */
    static constexpr uint16_t tileState(Light l1, Light l2 = Light::Off,
                                        Aspect tr = Aspect::Off,
                                        Aspect tl = Aspect::Off,
                                        Aspect br = Aspect::Off,
                                        Aspect bl = Aspect::Off)
    {
        return uint16_t(uint16_t(l1) | uint16_t(l2) << 2 | uint16_t(tr) << 4
                        | uint16_t(tl) << 6 | uint16_t(br) << 8
                        | uint16_t(bl) << 10);
    }

    static void start_server();

    /* ---- ESP32 -> navigateurs (appelables depuis n'importe quelle tâche) ----
     */

    /* Disposition complète (mots 32 bits). Envoyée à tous, et à chaque nouveau
     * client. */
    static void publishTiles(const uint32_t *tiles, size_t count);

    /* État d'une case. Les changements sont regroupés : appeler aussi souvent
       que nécessaire, un seul message part pour plusieurs changements
       rapprochés. */
    static void setLight(uint8_t tileId, uint16_t state);

    /* Petit message affiché en bas de l'écran de tous les clients. */
    static void notify(const char *text, bool error = false);

    /* Message JSON quelconque (déjà formaté). fd < 0 = tous les clients. */
    static bool send(const std::string &json, int fd = -1);

    /* ---- navigateurs -> ESP32 ---- */

    /* Config (IDs des add-ons, aiguillages, zones, détecteurs). Appelé une fois
       à l'enregistrement avec la config stockée, puis à chaque modification.
       Exécuté dans la tâche du serveur HTTP : rester bref. */
    using ConfigHandler = std::function<void(const char *json, size_t len)>;
    static void onConfig(ConfigHandler handler);

    /* Messages dont le type n'est pas géré ici (« get », « ping », « cfg »).
       root = message JSON décodé (libéré après l'appel). Tâche HTTP : rester
       bref. */
    using MessageHandler =
        std::function<void(int fd, const char *type, const cJSON *root)>;
    static void onMessage(MessageHandler handler);

    /* Bouton pressé / relâché dans le mode « Utiliser » du site.
       corner : même ordre que le mot 32 bits (0 haut droit, 1 haut gauche, 2
       bas droit, 3 bas gauche) addonId : ID configuré pour ce bouton (-1 si
       aucun). Tâche HTTP : rester bref. */
    using ButtonHandler = std::function<void(uint8_t tileId, uint8_t corner,
                                             int16_t addonId, bool pressed)>;
    static void onButton(ButtonHandler handler);

    /* Copie de la config actuelle (JSON). */
    static std::string config();
};
