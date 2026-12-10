'use client';

import { Button, Dialog, Spinner, Text } from '@vapor-ui/core';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: string;
  confirmText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}

export default function ConfirmDialog({
  open,
  title,
  description,
  confirmText = '확인',
  onConfirm,
  onCancel,
  loading = false,
}: ConfirmDialogProps) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <Dialog.Popup
        className="z-50 max-w-[92vw]"
        overlayElement={<Dialog.OverlayPrimitive className="z-40" />}
      >
        <Dialog.Header>
          <Dialog.Title>{title}</Dialog.Title>
        </Dialog.Header>
        {description ? (
          <Dialog.Body>
            <Text typography="body2" render={<p />} className="text-gray-600">
              {description}
            </Text>
          </Dialog.Body>
        ) : null}
        <Dialog.Footer className="justify-end gap-2">
          <Button variant="outline" colorPalette="secondary" onClick={onCancel} disabled={loading}>
            취소
          </Button>
          <Button
            variant="fill"
            colorPalette="danger"
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? <Spinner size="md" /> : confirmText}
          </Button>
        </Dialog.Footer>
      </Dialog.Popup>
    </Dialog.Root>
  );
}
