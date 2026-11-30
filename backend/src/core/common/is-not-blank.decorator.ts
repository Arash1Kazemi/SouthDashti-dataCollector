import { ValidateBy, type ValidationOptions } from 'class-validator';
import { isBlankText } from './text';

/**
 * Rejects a string that is empty after normalization. Contributor text is stored verbatim
 * and normalized in the service, so the DTO validates the normalized form without changing
 * the value it receives.
 */
export function IsNotBlank(options?: ValidationOptions): PropertyDecorator {
    return ValidateBy(
        {
            name: 'isNotBlank',
            validator: {
                validate: (value: unknown) => typeof value === 'string' && !isBlankText(value),
                defaultMessage: () => '$property must not be blank',
            },
        },
        options,
    );
}
