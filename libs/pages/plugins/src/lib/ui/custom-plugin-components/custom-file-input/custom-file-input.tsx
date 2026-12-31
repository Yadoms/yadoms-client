import { FileInput } from '@mantine/core';
import { IconFileUpload } from '@tabler/icons-react';
import dayjs from 'dayjs';
import React, { useState } from 'react';
import { FileField, PluginFileValue } from '@yadoms/domain/plugins';
import LinkifyText from '../../linkify-text/linkify-text';
import { FormReturnType } from '../../FormReturnType';

export interface CustomFileInputProps {
  pluginKey: string;
  field: FileField;
  form: FormReturnType;
  path: string;
}

export function CustomFileInput(props: CustomFileInputProps) {
  const [file, setFile] = useState<File | null>(null);
  const inputProps = props.form.getInputProps(props.path);
  const currentValue = inputProps.value as PluginFileValue | null | undefined;

  const onChange = async (selectedFile: File | null) => {
    setFile(selectedFile);
    if (!selectedFile) {
      props.form.setFieldValue(props.path, null);
      return;
    }
    try {
      props.form.setFieldValue(
        props.path,
        await toPluginFileValue(selectedFile)
      );
    } catch {
      setFile(null);
      props.form.setFieldValue(props.path, null);
      props.form.setFieldError(
        props.path,
        `Unable to read file ${selectedFile.name}`
      );
    }
  };

  return (
    <FileInput
      key={props.form.key(props.path)}
      value={file}
      onChange={onChange}
      error={inputProps.error}
      leftSection={<IconFileUpload size="1rem" stroke={1.5} />}
      label={props.field.name}
      placeholder={currentValue?.name ?? props.field.name}
      description={<LinkifyText text={props.field.description} />}
      inputWrapperOrder={['label', 'error', 'input', 'description']}
      accept={toAccept(props.field.filter)}
      withAsterisk={!!props.field.required}
      clearable
    />
  );
}

function toAccept(filter: FileField['filter']): string | undefined {
  return Array.isArray(filter) ? filter.join(',') : filter;
}

function toPluginFileValue(file: File): Promise<PluginFileValue> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      resolve({
        name: file.name,
        size: file.size,
        type: file.type,
        lastModified: dayjs(file.lastModified).format('YYYYMMDD[T]HHmmss'),
        content: dataUrl.substring(dataUrl.indexOf(',') + 1),
      });
    };
    reader.onerror = () => reject(reader.error);
    reader.onabort = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export default CustomFileInput;
