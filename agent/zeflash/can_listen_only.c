/*
 * Zeflash (ESP32-S3) listen-only CAN capture: reference for the firmware team.
 *
 * The ESP32-S3's TWAI controller is ISO 11898-1 compatible. In TWAI_MODE_LISTEN_ONLY it never transmits:
 * no data frames, no ACK bits, no error frames, so a fitted device cannot disturb the vehicle bus.
 * Each received frame is written as one candump log line, the format the Zipsure agent and server import.
 *
 * Wiring: a 3.3 V CAN transceiver between the TWAI pins and CAN_H / CAN_L. For listen-only enforced in hardware
 * (checklist item V11), hold the transceiver in silent mode (for example the TJA1051's S pin tied high) or leave its
 * TXD input pulled high and unconnected to any GPIO.
 *
 * Bitrate: 250 kbit/s for SAE J1939 buses and trucks, 500 kbit/s for OBD-II on CAN in most cars.
 * Timestamps: sync the RTC (SNTP over the SIM link) before capturing; the analysis uses frame timing.
 * Legacy driver API (driver/twai.h), ESP-IDF v4.3 and later.
 */
#include <stdio.h>
#include <sys/time.h>
#include "driver/twai.h"
#include "esp_err.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

#define CAN_TX_GPIO GPIO_NUM_5 /* change to the board's pins */
#define CAN_RX_GPIO GPIO_NUM_4

/* Provided by the existing Zeflash upload path (buffer, gzip, push to AWS over the SIM). */
extern void capture_buffer_append(const char *line, int len);

esp_err_t can_listen_only_start(uint32_t bitrate)
{
    twai_general_config_t g = TWAI_GENERAL_CONFIG_DEFAULT(CAN_TX_GPIO, CAN_RX_GPIO, TWAI_MODE_LISTEN_ONLY);
    g.rx_queue_len = 128;
    twai_timing_config_t t = (bitrate == 500000) ? (twai_timing_config_t)TWAI_TIMING_CONFIG_500KBITS()
                                                 : (twai_timing_config_t)TWAI_TIMING_CONFIG_250KBITS();
    twai_filter_config_t f = TWAI_FILTER_CONFIG_ACCEPT_ALL();
    esp_err_t err = twai_driver_install(&g, &t, &f);
    if (err != ESP_OK) {
        return err;
    }
    return twai_start();
}

/* "(1764600000.123456) can0 18FEF100#FF00200000FFFFFF\n" */
int can_format_candump(const twai_message_t *m, char *buf, size_t len)
{
    struct timeval tv;
    gettimeofday(&tv, NULL);
    int n = snprintf(buf, len, "(%lld.%06ld) can0 ", (long long)tv.tv_sec, (long)tv.tv_usec);
    n += m->extd ? snprintf(buf + n, len - n, "%08lX#", (unsigned long)m->identifier)
                 : snprintf(buf + n, len - n, "%03lX#", (unsigned long)m->identifier);
    if (m->rtr) {
        n += snprintf(buf + n, len - n, "R");
    } else {
        for (int i = 0; i < m->data_length_code && i < 8; i++) {
            n += snprintf(buf + n, len - n, "%02X", m->data[i]);
        }
    }
    n += snprintf(buf + n, len - n, "\n");
    return n;
}

/* Runs for the capture window requested by the Zipsure job, then stops the driver. */
void can_capture_task(void *arg)
{
    uint32_t seconds = (uint32_t)(uintptr_t)arg;
    TickType_t end = xTaskGetTickCount() + pdMS_TO_TICKS(seconds * 1000);
    twai_message_t m;
    char line[64];
    while (xTaskGetTickCount() < end) {
        if (twai_receive(&m, pdMS_TO_TICKS(500)) == ESP_OK) {
            int n = can_format_candump(&m, line, sizeof line);
            capture_buffer_append(line, n);
        }
    }
    twai_stop();
    twai_driver_uninstall();
    vTaskDelete(NULL);
}
