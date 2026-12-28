import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import {
  Alert,
  Button,
  Group,
  Modal,
  NumberInput,
  Stack,
  Text,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ServerLocation } from '../summary-api';

const DEFAULT_LATITUDE = 48.8566;
const DEFAULT_LONGITUDE = 2.3522;
const DEFAULT_ALTITUDE = 0;

function roundCoordinate(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

function createPinIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<svg width="28" height="36" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 2px 4px rgba(0,0,0,0.35));">
      <path d="M14 0C6.268 0 0 6.268 0 14c0 10.5 14 22 14 22s14-11.5 14-22C28 6.268 21.732 0 14 0z" fill="#228be6"/>
      <circle cx="14" cy="14" r="5.5" fill="#ffffff"/>
    </svg>`,
    iconSize: [28, 36],
    iconAnchor: [14, 36],
  });
}

export interface LocationPickerModalProps {
  opened: boolean;
  onClose: () => void;
  initialLocation?: ServerLocation;
  onSave: (location: {
    latitude: number;
    longitude: number;
    altitude: number;
  }) => Promise<void>;
}

export function LocationPickerModal({
  opened,
  onClose,
  initialLocation,
  onSave,
}: LocationPickerModalProps) {
  const { t } = useTranslation();
  const [mapContainer, setMapContainer] = useState<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  const hasInitialCoords =
    initialLocation !== undefined &&
    Number.isFinite(initialLocation.latitude) &&
    Number.isFinite(initialLocation.longitude);

  const [latitude, setLatitude] = useState<number>(
    hasInitialCoords ? initialLocation.latitude : DEFAULT_LATITUDE
  );
  const [longitude, setLongitude] = useState<number>(
    hasInitialCoords ? initialLocation.longitude : DEFAULT_LONGITUDE
  );
  const [altitude, setAltitude] = useState<number>(
    initialLocation?.altitude ?? DEFAULT_ALTITUDE
  );
  const [isSaving, setIsSaving] = useState(false);
  const [tileError, setTileError] = useState(false);

  useEffect(() => {
    if (!opened) return;

    const nextHasCoords =
      initialLocation !== undefined &&
      Number.isFinite(initialLocation.latitude) &&
      Number.isFinite(initialLocation.longitude);

    setLatitude(nextHasCoords ? initialLocation.latitude : DEFAULT_LATITUDE);
    setLongitude(nextHasCoords ? initialLocation.longitude : DEFAULT_LONGITUDE);
    setAltitude(initialLocation?.altitude ?? DEFAULT_ALTITUDE);
    setTileError(false);
  }, [opened, initialLocation]);

  useEffect(() => {
    if (!opened || !mapContainer) return;

    const startLat = hasInitialCoords
      ? initialLocation.latitude
      : DEFAULT_LATITUDE;
    const startLng = hasInitialCoords
      ? initialLocation.longitude
      : DEFAULT_LONGITUDE;
    const startZoom =
      hasInitialCoords && (startLat !== 0 || startLng !== 0) ? 13 : 5;

    const map = L.map(mapContainer).setView([startLat, startLng], startZoom);
    mapRef.current = map;

    let anyTileLoaded = false;
    const tiles = L.tileLayer(
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }
    );

    tiles.on('tileload', () => {
      anyTileLoaded = true;
      setTileError(false);
    });

    tiles.on('tileerror', () => {
      if (!anyTileLoaded) {
        setTileError(true);
      }
    });

    tiles.addTo(map);

    const marker = L.marker([startLat, startLng], {
      draggable: true,
      icon: createPinIcon(),
    }).addTo(map);
    markerRef.current = marker;

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      setLatitude(roundCoordinate(pos.lat));
      setLongitude(roundCoordinate(pos.lng));
    });

    map.on('click', (event: L.LeafletMouseEvent) => {
      const nextLat = roundCoordinate(event.latlng.lat);
      const nextLng = roundCoordinate(event.latlng.lng);
      marker.setLatLng([nextLat, nextLng]);
      setLatitude(nextLat);
      setLongitude(nextLng);
    });

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(mapContainer);

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 200);

    return () => {
      window.clearTimeout(resizeTimer);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Initialize map when modal opens and container mounts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, mapContainer]);

  useEffect(() => {
    if (!mapRef.current || !markerRef.current) return;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;

    const current = markerRef.current.getLatLng();
    if (
      Math.abs(current.lat - latitude) > 1e-7 ||
      Math.abs(current.lng - longitude) > 1e-7
    ) {
      markerRef.current.setLatLng([latitude, longitude]);
      mapRef.current.panTo([latitude, longitude]);
    }
  }, [latitude, longitude]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSave({
        latitude: Number.isFinite(latitude) ? latitude : 0,
        longitude: Number.isFinite(longitude) ? longitude : 0,
        altitude: Number.isFinite(altitude) ? altitude : 0,
      });
      notifications.show({
        color: 'green',
        message: t('summary.locationModal.saved'),
      });
      onClose();
    } catch (error) {
      console.error('Failed to save server location:', error);
      notifications.show({
        color: 'red',
        message: t('summary.locationModal.saveError'),
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      size="lg"
      title={t('summary.locationModal.title')}
      centered
    >
      <Stack gap="md">
        <Text size="sm" c="dimmed">
          {t('summary.locationModal.hint')}
        </Text>
        {tileError && (
          <Alert color="yellow" variant="light">
            {t('summary.locationModal.tileError')}
          </Alert>
        )}
        <div
          ref={setMapContainer}
          style={{
            height: 360,
            width: '100%',
            borderRadius: 8,
            overflow: 'hidden',
            backgroundColor: '#f1f3f5',
          }}
        />
        <Group grow>
          <NumberInput
            label={t('summary.locationModal.latitude')}
            value={latitude}
            onChange={(val) => {
              if (typeof val === 'number') setLatitude(val);
            }}
            min={-90}
            max={90}
            decimalScale={6}
            step={0.001}
          />
          <NumberInput
            label={t('summary.locationModal.longitude')}
            value={longitude}
            onChange={(val) => {
              if (typeof val === 'number') setLongitude(val);
            }}
            min={-180}
            max={180}
            decimalScale={6}
            step={0.001}
          />
          <NumberInput
            label={t('summary.locationModal.altitude')}
            value={altitude}
            onChange={(val) => {
              if (typeof val === 'number') setAltitude(val);
            }}
            decimalScale={1}
            step={1}
          />
        </Group>
        <Group justify="flex-end" mt="xs">
          <Button variant="default" onClick={onClose} disabled={isSaving}>
            {t('common.cancel')}
          </Button>
          <Button onClick={handleSave} loading={isSaving}>
            {t('common.save')}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

export default LocationPickerModal;
