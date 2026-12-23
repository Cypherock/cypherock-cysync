import {
  Container,
  CustomInputSend,
  Flex,
  LangDisplay,
  parseLangTemplate,
  TextAreaInput,
  Typography,
} from '@cypherock/cysync-ui';
import lodash from 'lodash';
import React, { useCallback, useEffect, useState } from 'react';

interface ZcashMemoInputProps {
  label: string;
  placeholder: string;
  helper: string;
  counter: string;
  maxBytes: number;
  initialValue?: string;
  error?: string;
  isDisabled?: boolean;
  onChange: (value: string) => Promise<void>;
}

const byteLength = (text: string) => new TextEncoder().encode(text).length;

export const ZcashMemoInput: React.FC<ZcashMemoInputProps> = ({
  label,
  placeholder,
  helper,
  counter,
  maxBytes,
  initialValue,
  error,
  isDisabled,
  onChange,
}) => {
  const [value, setValue] = useState(initialValue ?? '');

  const debouncedOnChange = useCallback(lodash.debounce(onChange, 300), []);

  // Send the last keystrokes before Continue or closing, not 300ms later
  useEffect(
    () => () => {
      debouncedOnChange.flush();
    },
    [],
  );

  const handleChange = (newValue: string) => {
    setValue(newValue);
    debouncedOnChange(newValue);
  };

  const bytes = byteLength(value);
  const isOverLimit = bytes > maxBytes;

  return (
    <Container display="flex" direction="column" width="full" gap={8}>
      <Typography
        variant="span"
        color="muted"
        $fontSize={13}
        $alignSelf="start"
      >
        <LangDisplay text={label} />
      </Typography>
      {/* Figma Z2: 72px box with the same border as the note and address inputs */}
      <CustomInputSend
        error={isOverLimit ? 'error' : ''}
        style={{ paddingRight: 0 }}
      >
        <TextAreaInput
          placeholder={placeholder}
          value={value}
          onChange={handleChange}
          onBlur={() => debouncedOnChange.flush()}
          disabled={isDisabled}
          height={70}
          mb={0}
        />
      </CustomInputSend>
      <Flex justify="space-between" width="full" gap={8}>
        <Typography
          variant="span"
          color={error ? 'error' : 'muted'}
          $fontSize={12}
          $textAlign="left"
        >
          {error !== undefined && error !== '' ? (
            error
          ) : (
            <LangDisplay text={helper} />
          )}
        </Typography>
        <Typography
          variant="span"
          color={isOverLimit ? 'error' : 'muted'}
          $fontSize={12}
          $whiteSpace="nowrap"
        >
          {parseLangTemplate(counter, { count: bytes, max: maxBytes })}
        </Typography>
      </Flex>
    </Container>
  );
};

ZcashMemoInput.defaultProps = {
  initialValue: undefined,
  error: undefined,
  isDisabled: undefined,
};
