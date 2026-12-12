package com.hooledger;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import java.util.NoSuchElementException;

@RestControllerAdvice
class ApiErrors {
    record ErrorMessage(String message) {}

    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    ErrorMessage invalid(IllegalArgumentException error) {
        return new ErrorMessage(error.getMessage());
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class})
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    ErrorMessage malformed() {
        return new ErrorMessage("입력 항목과 날짜·금액 형식을 확인해 주세요.");
    }

    @ExceptionHandler(NoSuchElementException.class)
    @ResponseStatus(HttpStatus.NOT_FOUND)
    ErrorMessage notFound() {
        return new ErrorMessage("요청한 항목을 찾을 수 없습니다.");
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    ErrorMessage conflict() {
        return new ErrorMessage("중복된 값이 있거나 연결할 수 없는 항목입니다.");
    }
}
