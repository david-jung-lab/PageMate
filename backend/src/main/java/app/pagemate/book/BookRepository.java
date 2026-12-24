package app.pagemate.book;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface BookRepository extends JpaRepository<Book, Long> {
    int countByOwnerId(Long ownerId);
    List<Book> findByOwnerIdAndStatus(Long ownerId, BookStatus status);

    /**
     * 책을 거래에 묶기 전 조회. 다른 거래가 같은 책을 먼저 가져가지 못하게 행을 잠근다.
     * 두 거래가 서로를 기다리지 않도록 항상 id 순서로 잠근다.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT b FROM Book b WHERE b.id IN :ids ORDER BY b.id")
    List<Book> findAllByIdForUpdate(@Param("ids") Collection<Long> ids);
}
