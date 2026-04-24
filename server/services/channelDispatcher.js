/**
 * Channel dispatcher service.
 *
 * This module is responsible for sending the notification payload to
 * one or more delivery channels. It currently returns a mocked result
 * but can be extended with real provider integrations.
 */
export async function dispatchToChannels(notification) {
  const channels = notification.channels || [];

  return {
    channelsProcessed: channels,
    delivered: true,
    id: `mock-${Date.now()}`
  };
}
